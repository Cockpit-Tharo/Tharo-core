'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { apiClient } from '@/lib/api';
import { Tenant } from '@/types';
import {
  SalonPayrollPaymentMode,
  SalonPayrollRecord,
  SalonPayrollStatus,
  SalonPayrollSummary,
} from '@/types/salon';
import { SalonKpiCard, SalonKpiStrip } from '../shared/SalonKpiStrip';
import {
  MicroCapsuleBars,
  MicroGradientRing,
  MicroProportionalTrack,
  MicroStepDots,
} from '@/components/widgets/SalonBentoCharts';
import { SalonSplitInspector } from '../shared/SalonSplitInspector';
import { SalonSegmentedControl } from '../shared/SalonSegmentedControl';
import { SalonSelect } from '../shared/SalonSelect';
import { SalonNoticeToast } from '../shared/SalonConfirmPopover';
import {
  SALON_MOBILE_CARD_GRID_CLASS,
  SALON_STANDARD_GRID_BREAKPOINTS,
  SALON_STANDARD_GRID_COLS_CLASS,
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
  SalonAtlasFilterSection,
  SalonSemanticAtlas,
  SalonZoomCanvas,
  appendAtlasViewOption,
  useSalonAnchorPage,
  useSalonAtlasReturnPulse,
  useSalonGridZoomGesture,
} from '../shared/SalonSemanticAtlas';
import {
  Award,
  Building2,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  IndianRupee,
  LayoutGrid,
  ListChecks,
  PanelLeftClose,
  Printer,
  Receipt,
  RefreshCw,
  Send,
  ShieldCheck,
  List,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';

interface SalonPayrollViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  showKpiWidgets?: boolean;
  onNavigateToStaff?: () => void;
  onNavigateToExpenses?: () => void;
}

const PAYROLL_LEFT_RAIL_STORAGE_KEY = 'salon_payroll_left_rail_open';

const MONTH_SHORT_LABELS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

function formatPayrollMonthLabel(yyyyMm: string): string {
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
  if (status === 'paid') {
    return {
      label: 'Paid',
      cls: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-white/[0.05] dark:text-zinc-200 dark:border-white/[0.1]',
    };
  }
  if (status === 'approved') {
    return {
      label: 'Approved',
      cls: 'bg-teal-50 text-teal-700 border-teal-200/80 dark:bg-white/[0.05] dark:text-zinc-200 dark:border-white/[0.1]',
    };
  }
  return {
    label: 'Draft',
    cls: 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-white/[0.05] dark:text-zinc-300 dark:border-white/[0.1]',
  };
}

export const SalonPayrollView: React.FC<SalonPayrollViewProps> = ({
  tenant,
  showKpiWidgets = true,
  onNavigateToStaff,
  onNavigateToExpenses,
}) => {
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const [pickerYear, setPickerYear] = useState<number>(() => new Date().getFullYear());
  const [records, setRecords] = useState<SalonPayrollRecord[]>([]);
  const [summary, setSummary] = useState<SalonPayrollSummary | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | SalonPayrollStatus>('all');
  const [employmentFilter, setEmploymentFilter] = useState<'all' | 'Full-Time' | 'Part-Time' | 'Consultant'>('all');
  const [selectedRole, setSelectedRole] = useState<string>('All');
  const [viewMode, setViewMode] = useState<SalonViewMode>('table');
  const [pageState, setPageState] = useState<{ key: string; page: number }>({ key: '', page: 1 });
  const filterKey = `${selectedMonth}|${statusFilter}|${employmentFilter}|${selectedRole}|${searchQuery}`;
  const currentPage = pageState.key === filterKey ? pageState.page : 1;
  const setCurrentPage = useCallback(
    (next: number) => setPageState({ key: filterKey, page: next }),
    [filterKey]
  );
  const [openSections, setOpenSections] = useState({
    period: true,
    status: false,
    empType: false,
    role: false,
  });

  // Right Inspector State
  const [selectedRecord, setSelectedRecord] = useState<SalonPayrollRecord | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'payslip' | 'disburse'>('payslip');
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
      if (showSpinner) setIsLoading(true);
      try {
        const res = await apiClient<{
          success: boolean;
          month: string;
          summary: SalonPayrollSummary;
          records: SalonPayrollRecord[];
        }>(`/api/salon/payroll?month=${encodeURIComponent(monthStr)}`);
        if (res?.success) {
          setRecords(res.records || []);
          setSummary(res.summary || null);
          setSelectedRecord((prev) => {
            if (!prev) return null;
            const refreshed = (res.records || []).find((r) => r._id === prev._id) || null;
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
    [syncAdjustFromRecord]
  );

  useEffect(() => {
    let active = true;
    apiClient<{
      success: boolean;
      month: string;
      summary: SalonPayrollSummary;
      records: SalonPayrollRecord[];
    }>(`/api/salon/payroll?month=${encodeURIComponent(selectedMonth)}`)
      .then((res) => {
        if (!active || !res?.success) return;
        setRecords(res.records || []);
        setSummary(res.summary || null);
        setSelectedRecord((prev) => {
          if (!prev) return null;
          const refreshed = (res.records || []).find((r) => r._id === prev._id) || null;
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
  }, [selectedMonth, syncAdjustFromRecord]);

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
    syncAdjustFromRecord(rec);
  };

  const handleSaveAdjustments = async (nextStatus?: 'draft' | 'approved') => {
    if (!selectedRecord) return;
    setIsBusy(true);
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
      showNotice(err instanceof Error ? err.message : 'Failed to update payroll adjustments', 'error');
    } finally {
      setIsBusy(false);
    }
  };

  const handleDisbursePayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRecord) return;
    setIsBusy(true);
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
      showNotice(err instanceof Error ? err.message : 'Failed to disburse payroll', 'error');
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
          body: JSON.stringify({ month: selectedMonth }),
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

  const handleExportCsv = () => {
    if (records.length === 0) {
      showNotice(`No payroll rows for ${formatPayrollMonthLabel(selectedMonth)}`);
      return;
    }
    const headers = [
      'Month', 'Emp Code', 'Staff Name', 'Role', 'PAN', 'Bank', 'Account', 'IFSC',
      'Present Days', 'Paid Leave', 'LOP Days', 'OT Hours',
      'Basic Wage (50%)', 'HRA', 'Other Allow', 'Overtime Pay', 'Bonus',
      'Service Sales', 'Service Comm', 'Retail Sales', 'Retail Comm',
      'PT', 'EPF (Emp)', 'ESIC (Emp)', 'TDS', 'LOP Ded', 'Advance Ded',
      'Net Payable', 'Status', 'Payment Mode', 'UTR / Ref',
    ];
    const rows = records.map((r) => [
      r.month,
      r.employeeCode || '',
      `"${r.staffName.replace(/"/g, '""')}"`,
      `"${r.role.replace(/"/g, '""')}"`,
      r.panNumber || '',
      `"${r.bankDetails?.bankName || ''}"`,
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
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `salon_indian_payroll_${selectedMonth}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showNotice(`Exported Indian payroll register (${records.length} slips)`);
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
            <tr><td>Basic Wage (50% Rule)</td><td class="num">${rec.basicWage.toLocaleString('en-IN')}</td><td>Professional Tax (PT)</td><td class="num">${rec.professionalTax.toLocaleString('en-IN')}</td></tr>
            <tr><td>HRA Allowance</td><td class="num">${rec.hraAllowance.toLocaleString('en-IN')}</td><td>Employee EPF (12%)</td><td class="num">${rec.epfEmployee.toLocaleString('en-IN')}</td></tr>
            <tr><td>Special &amp; Other Allowances</td><td class="num">${rec.otherAllowance.toLocaleString('en-IN')}</td><td>Employee ESIC (0.75%)</td><td class="num">${rec.esicEmployee.toLocaleString('en-IN')}</td></tr>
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
    win.print();
  };

  const roleCounts = useMemo(() => {
    const map: Record<string, number> = { All: records.length };
    records.forEach((r) => {
      map[r.role] = (map[r.role] || 0) + 1;
    });
    return map;
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (employmentFilter !== 'all' && r.employmentType !== employmentFilter) return false;
      if (selectedRole !== 'All' && r.role !== selectedRole) return false;
      if (!q) return true;
      return (
        r.staffName.toLowerCase().includes(q) ||
        r.role.toLowerCase().includes(q) ||
        (r.employeeCode || '').toLowerCase().includes(q) ||
        (r.panNumber || '').toLowerCase().includes(q) ||
        (r.bankDetails?.bankName || '').toLowerCase().includes(q) ||
        (r.bankDetails?.upiId || '').toLowerCase().includes(q)
      );
    });
  }, [records, statusFilter, employmentFilter, selectedRole, searchQuery]);

  const activeFilterCount =
    (statusFilter !== 'all' ? 1 : 0) +
    (employmentFilter !== 'all' ? 1 : 0) +
    (selectedRole !== 'All' ? 1 : 0);

  const isRightInspectorOpen = selectedRecord !== null;
  const [highlightedPayrollId, triggerPayrollPulse] = useSalonAtlasReturnPulse();
  const payrollCanvasRef = useRef<HTMLDivElement>(null);
  const filterController = useSalonFilterController(
    PAYROLL_LEFT_RAIL_STORAGE_KEY,
    true,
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
    viewMode,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen,
    hasKpiRow: showKpiWidgets,
    tableRowHeight: 62,
    gridCardHeight: 164,
    mobileCardHeight: 112,
    maxGridCols: 4,
    containerRef: payrollCanvasRef,
    gridBreakpoints: SALON_STANDARD_GRID_BREAKPOINTS,
  });

  useSalonAnchorPage({
    items: filteredRecords,
    getItemId: (rec) => rec._id,
    activeId: isRightInspectorOpen && selectedRecord ? selectedRecord._id : null,
    pageSize: dynamicPageSize,
    currentPage,
    onPageChange: setCurrentPage,
    isActive: viewMode === 'table' || viewMode === 'grid',
  });

  const { pagedItems } = useMemo(
    () => paginateSalonItems(filteredRecords, currentPage, dynamicPageSize),
    [filteredRecords, currentPage, dynamicPageSize]
  );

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
    records.forEach((r) => {
      if (r.status !== 'paid') unpaidAmount += Number(r.netPayable || 0);
      totalOvertimePay += Number(r.overtimePay || 0);
      totalBonus += Number(r.bonus || 0);
      totalLopAndAdvance += Number(r.lopDeduction || 0) + Number(r.advanceDeduction || 0);
      employerBurden += Number(r.epfEmployer || 0) + Number(r.esicEmployer || 0);
    });
    const totalStaff = Math.max(summary?.totalStaff ?? records.length, 1);
    const paidPct = Math.round(((summary?.paidCount ?? 0) / totalStaff) * 100);
    const approvedPct = Math.round(((summary?.approvedCount ?? 0) / totalStaff) * 100);
    const draftPct = Math.max(0, 100 - paidPct - approvedPct);
    const commRatioPct =
      (summary?.totalGrossSales ?? 0) > 0
        ? Math.min(100, Math.round(((summary?.totalCommissionsPayable ?? 0) / (summary?.totalGrossSales || 1)) * 100))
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
  }, [records, summary]);

  return (
    <div className="space-y-3 lg:space-y-0 lg:flex-1 lg:h-full lg:min-h-0 lg:flex lg:flex-col lg:overflow-hidden @container">
      <SalonNoticeToast notice={notice} onDismiss={() => setNotice(null)} />

      {/* 4 Indian Payroll & Statutory Bento KPI Cards */}
      <SalonKpiStrip visible={showKpiWidgets}>
        <SalonKpiCard
          label={`Net Pool (${formatPayrollMonthLabel(selectedMonth)})`}
          value={`₹${(summary?.totalNetPayoutPool ?? 0).toLocaleString('en-IN')}`}
          tone={payrollPulse.unpaidAmount > 0 ? 'amber' : 'teal'}
          badge={
            payrollPulse.unpaidAmount > 0
              ? `₹${payrollPulse.unpaidAmount.toLocaleString('en-IN')} due`
              : '100% settled'
          }
          subtext={`${summary?.paidCount ?? 0} paid · ${summary?.approvedCount ?? 0} approved · ${summary?.draftCount ?? 0} draft`}
          tooltip={`Net payout pool: ₹${(summary?.totalNetPayoutPool ?? 0).toLocaleString('en-IN')} · Unpaid balance: ₹${payrollPulse.unpaidAmount.toLocaleString('en-IN')} · Settled: ${summary?.paidCount ?? 0}/${summary?.totalStaff ?? 0}`}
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
          value={`₹${(summary?.totalCommissionsPayable ?? 0).toLocaleString('en-IN')}`}
          tone="teal"
          badge={`${payrollPulse.commRatioPct}% of sales`}
          subtext={`Svc ₹${(summary?.totalServiceCommission ?? 0).toLocaleString('en-IN')} · Retail ₹${(summary?.totalProductCommission ?? 0).toLocaleString('en-IN')}`}
          tooltip={`Attributed sales: ₹${(summary?.totalGrossSales ?? 0).toLocaleString('en-IN')} · Service commissions: ₹${(summary?.totalServiceCommission ?? 0).toLocaleString('en-IN')} · Retail commissions: ₹${(summary?.totalProductCommission ?? 0).toLocaleString('en-IN')}`}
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
          label="Statutory Burden (50% Basic)"
          value={`₹${(summary?.totalDeductions ?? 0).toLocaleString('en-IN')}`}
          tone="blue"
          badge={`+₹${payrollPulse.employerBurden.toLocaleString('en-IN')} emp`}
          subtext={`Base ₹${(summary?.totalFixedBase ?? 0).toLocaleString('en-IN')} · EPF · ESIC · PT · TDS`}
          tooltip={`Employee deductions (EPF/ESIC/PT/TDS/LOP): ₹${(summary?.totalDeductions ?? 0).toLocaleString('en-IN')} · Employer EPF+ESIC contribution: ₹${payrollPulse.employerBurden.toLocaleString('en-IN')} · Statutory 50% Basic: ₹${(summary?.totalBasicWage ?? 0).toLocaleString('en-IN')}`}
          microVisual={<MicroStepDots filled={5} tone="blue" />}
        />
      </SalonKpiStrip>

      <MotionConfig reducedMotion="user">
        <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-hidden w-full min-w-0">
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
                      onClick={() => {
                        setStatusFilter('all');
                        setEmploymentFilter('all');
                        setSelectedRole('All');
                        setSearchQuery('');
                      }}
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
                        onClick={() => setPickerYear((y) => y + 1)}
                        aria-label="Next year"
                        data-tahoe-tooltip="Next year"
                        className="h-5 w-6 rounded-md flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-white/80 dark:hover:bg-white/[0.08] cursor-pointer transition-colors"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-4 gap-1">
                      {MONTH_SHORT_LABELS.map((lbl, idx) => {
                        const mm = String(idx + 1).padStart(2, '0');
                        const val = `${pickerYear}-${mm}`;
                        const active = selectedMonth === val;
                        return (
                          <button
                            key={val}
                            type="button"
                            onClick={() => setSelectedMonth(val)}
                            className={`h-7 rounded-lg text-[11px] font-semibold cursor-pointer transition ${
                              active
                                ? 'bg-teal-700 text-white dark:bg-teal-600 shadow-2xs'
                                : 'bg-white/60 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300 hover:bg-white'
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
                  title="Settlement Status"
                  summary={statusFilter !== 'all' ? statusFilter : undefined}
                  isOpen={openSections.status}
                  onToggle={() => setOpenSections((p) => ({ ...p, status: !p.status }))}
                >
                  <div className="space-y-0.5">
                    {(
                      [
                        { id: 'all', label: 'All Payslips', count: records.length },
                        { id: 'draft', label: 'Draft Calculation', count: summary?.draftCount ?? 0 },
                        { id: 'approved', label: 'Approved Ready', count: summary?.approvedCount ?? 0 },
                        { id: 'paid', label: 'Paid / Disbursed', count: summary?.paidCount ?? 0 },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setStatusFilter(opt.id)}
                        className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12px] transition cursor-pointer ${
                          statusFilter === opt.id
                            ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-white/55'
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
                            : 'text-slate-700 dark:text-slate-300 hover:bg-white/55'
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
                            : 'text-slate-600 dark:text-slate-400 hover:bg-white/55'
                        }`}
                      >
                        {et === 'all' ? 'All Types' : et}
                      </button>
                    ))}
                  </div>
                </SalonFilterDisclosureSection>
              </div>
            </div>
          </SalonAdaptiveFilterDrawer>

          {/* Center Payroll Workspace */}
          <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden lg:gap-3 @container">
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
              </div>

              <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                <SalonListPagination
                  totalItems={filteredRecords.length}
                  currentPage={currentPage}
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
                      id: 'open-staff-shifts',
                      label: 'Open Staff & Shifts',
                      title: 'Open Staff & Shifts',
                      icon: <UserCheck className="w-4 h-4 shrink-0" />,
                      onClick: () => onNavigateToStaff?.(),
                      hidden: !onNavigateToStaff,
                    },
                    {
                      id: 'open-expenses-ledger',
                      label: 'View Logged Expenses',
                      title: 'View Logged Expenses',
                      icon: <Receipt className="w-4 h-4 shrink-0" />,
                      onClick: () => onNavigateToExpenses?.(),
                      hidden: !onNavigateToExpenses,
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
                {(summary?.draftCount ?? 0) > 0 && (
                  <SalonToolbarPrimaryButton
                    icon={<Check className="w-3.5 h-3.5" />}
                    label={`Approve Drafts (${summary?.draftCount})`}
                    mobileLabel="Approve"
                    compact={filterController.isToolbarCompact}
                    onClick={handleApproveAllDrafts}
                    disabled={isBusy}
                  />
                )}
              </div>
            </SalonToolbarBar>

            {/* Payroll Table or Grid */}
            {isLoading ? (
              <div className="p-12 text-center text-xs text-slate-400">
                <span className="salon-active-shimmer">Reconciling attendance, commissions &amp; taxes</span>
              </div>
            ) : filteredRecords.length === 0 ? (
              <div className="p-12 text-center bg-white dark:bg-[#14161c]/95 rounded-2xl border border-slate-200/80 dark:border-white/[0.09]">
                <Wallet className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  No payroll slips found for {formatPayrollMonthLabel(selectedMonth)}
                </p>
              </div>
            ) : viewMode === 'atlas' ? (
              <div ref={payrollCanvasRef} className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none pb-2 @container">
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
                      subtitle: [rec.role, rec.bankDetails?.bankName || 'UPI'].filter(Boolean).join(' · '),
                      metric: `₹${Math.round(rec.netPayable || 0).toLocaleString('en-IN')}`,
                      statusLabel: statusMeta.label,
                      secondaryBadge: `${rec.serviceCount || 0} srv`,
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
              <div ref={payrollCanvasRef} className="@container lg:flex-1 lg:min-h-0 flex flex-col">
                <div className={`${SALON_MOBILE_CARD_GRID_CLASS} pb-2`}>
                  {pagedItems.map((rec) => {
                    const totalComm = rec.serviceCommissionEarned + rec.productCommissionEarned;
                    const statusMeta = getPayrollStatusBadge(rec.status);
                    const isSel = selectedRecord?._id === rec._id;
                    return (
                      <div
                        key={`mob-${rec._id}`}
                        onClick={() => handleOpenInspector(rec)}
                        className={`p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5 cursor-pointer ${
                          isSel
                            ? 'ring-1 ring-slate-900/20 dark:ring-white/28 border-slate-400/80 dark:border-white/28'
                            : ''
                        } ${highlightedPayrollId === rec._id ? 'salon-atlas-target-ring' : ''}`}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-1.5">
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                                {rec.staffName}
                              </div>
                              <div className="text-[10.5px] text-slate-500 dark:text-slate-400 whitespace-normal break-words leading-snug">
                                {rec.role} · {rec.bankDetails?.bankName || 'UPI'}
                              </div>
                            </div>
                            <div className="text-right shrink-0 space-y-0.5">
                              <div className="text-xs font-bold text-slate-900 dark:text-zinc-100 tabular-nums">
                                ₹{rec.netPayable.toLocaleString('en-IN')}
                              </div>
                              <span
                                className={`inline-flex items-center justify-center text-[9.5px] font-semibold px-1.5 py-0.5 rounded-md border ${statusMeta.cls}`}
                              >
                                {statusMeta.label}
                              </span>
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-1 text-[10.5px] tabular-nums salon-tahoe-inset-well p-1.5 rounded-lg">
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
                          className="flex items-center justify-end gap-1.5 pt-1 border-t border-slate-100 dark:border-white/[0.07]"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => handleOpenInspector(rec)}
                            className="tahoe-touch-target relative min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white/85 dark:bg-white/[0.08] border border-slate-200/85 dark:border-white/10 text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <ListChecks className="w-3 h-3" />
                            <span>Inspect</span>
                          </button>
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
                <div className="hidden md:flex h-fit max-h-full lg:min-h-0 flex-col rounded-2xl salon-tahoe-table-shell overflow-hidden">
                <div className="overflow-x-auto lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                      <tr className="border-b border-slate-100 dark:border-white/[0.08] text-slate-500 dark:text-slate-400 text-[11px] font-semibold">
                        <th className="px-3 @[960px]:px-4 py-2.5 text-center align-middle whitespace-nowrap">Stylist &amp; Payout Account</th>
                        <th className="hidden @[760px]:table-cell px-2.5 py-2.5 text-center align-middle whitespace-nowrap">Fixed (50% Basic + HRA)</th>
                        <th className="hidden @[640px]:table-cell px-2.5 py-2.5 text-center align-middle whitespace-nowrap">Service &amp; Retail Comm.</th>
                        <th className="hidden @[1040px]:table-cell px-2.5 py-2.5 text-center align-middle whitespace-nowrap">Attendance &amp; OT</th>
                        <th className="hidden @[880px]:table-cell px-2.5 py-2.5 text-center align-middle whitespace-nowrap">Statutory &amp; LOP</th>
                        <th className="px-2.5 py-2.5 text-center align-middle whitespace-nowrap">Net Payable</th>
                        <th className="px-2.5 py-2.5 text-center align-middle whitespace-nowrap">Status</th>
                        <th className="pl-2 pr-3 @[960px]:px-4 py-2.5 text-center align-middle whitespace-nowrap">Payslip</th>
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
                            onClick={() => handleOpenInspector(rec)}
                            className={`cursor-pointer transition ${
                              isSel
                                ? 'bg-teal-50/50 dark:bg-teal-950/20'
                                : 'hover:bg-slate-50/70 dark:hover:bg-white/[0.04]'
                            }`}
                          >
                            <td className="px-3 @[960px]:px-4 py-2.5 text-left align-middle">
                              <div className="font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                                {rec.staffName}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-normal break-words leading-snug">
                                {rec.role}
                              </div>
                              <div className="text-[10.5px] text-slate-400 tabular-nums mt-0.5">
                                {rec.bankDetails?.bankName || 'UPI'} · {rec.panNumber || rec.employeeCode}
                              </div>
                              <div className="text-[10.5px] text-slate-500 tabular-nums leading-snug mt-0.5 @[760px]:hidden">
                                <span className="font-semibold text-slate-600 dark:text-slate-300">Fixed (50% Basic):</span> ₹{rec.salaryBase.toLocaleString('en-IN')}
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
                              <span
                                className={`inline-flex items-center justify-center text-[10.5px] font-semibold px-2 py-0.5 rounded-lg border ${statusMeta.cls}`}
                              >
                                {statusMeta.label}
                              </span>
                            </td>
                            <td
                              className="pl-2 pr-3 @[960px]:px-4 py-2.5 text-center align-middle"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="inline-flex flex-nowrap items-center justify-center gap-1 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => handleOpenInspector(rec)}
                                  data-tahoe-tooltip="Inspect Payslip & Disburse"
                                  aria-label={`Inspect payslip for ${rec.staffName}`}
                                  className="tahoe-touch-target relative p-1.5 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.08] transition cursor-pointer"
                                >
                                  <ListChecks className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handlePrintPayslip(rec)}
                                  data-tahoe-tooltip="Print Indian Payslip"
                                  aria-label={`Print payslip for ${rec.staffName}`}
                                  className="tahoe-touch-target relative p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.08] transition cursor-pointer"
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
              <div ref={payrollCanvasRef} className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none pb-2 @container">
                <SalonZoomCanvas modeKey="payroll-grid">
                <div className={SALON_STANDARD_GRID_COLS_CLASS}>
                  {pagedItems.map((rec) => {
                    const totalComm = rec.serviceCommissionEarned + rec.productCommissionEarned;
                    const statusMeta = getPayrollStatusBadge(rec.status);
                    const isSel = selectedRecord?._id === rec._id;
                    return (
                      <div
                        key={rec._id}
                        onClick={() => handleOpenInspector(rec)}
                        className={`p-2.5 rounded-2xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5 cursor-pointer ${
                          isSel
                            ? 'ring-1 ring-slate-900/20 dark:ring-white/28 border-slate-400/80 dark:border-white/28'
                            : ''
                        } ${highlightedPayrollId === rec._id ? 'salon-atlas-target-ring' : ''}`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-1.5">
                            <div className="min-w-0">
                              <h3 className="text-xs font-bold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                                {rec.staffName}
                              </h3>
                              <p className="text-[10.5px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                                {rec.role}
                              </p>
                            </div>
                            <span
                              className={`text-[9.5px] font-semibold px-1.5 py-0.5 rounded-md border shrink-0 ${statusMeta.cls}`}
                            >
                              {statusMeta.label}
                            </span>
                          </div>
                          <div className="mt-1.5 p-1.5 rounded-xl salon-tahoe-inset-well space-y-0.5 text-[10.5px] tabular-nums">
                            <div className="flex justify-between">
                              <span className="text-slate-500">Fixed (50% Basic)</span>
                              <span className="font-semibold text-slate-800 dark:text-zinc-200">
                                ₹{rec.salaryBase.toLocaleString('en-IN')}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500">Svc + Retail Comm</span>
                              <span className="font-semibold text-slate-800 dark:text-zinc-200">
                                +₹{totalComm.toLocaleString('en-IN')}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500">Statutory &amp; LOP</span>
                              <span className="font-semibold text-slate-700 dark:text-zinc-300">
                                -₹{rec.totalDeductions.toLocaleString('en-IN')}
                              </span>
                            </div>
                            <div className="flex justify-between pt-1 border-t border-slate-200/70 dark:border-white/[0.09] font-bold text-slate-900 dark:text-zinc-100">
                              <span>Net Payable</span>
                              <span>₹{rec.netPayable.toLocaleString('en-IN')}</span>
                            </div>
                          </div>
                        </div>

                        <div
                          className="mt-auto pt-1.5 border-t border-slate-100 dark:border-white/[0.08] flex items-center justify-between gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span className="text-[10.5px] text-slate-500 tabular-nums whitespace-normal break-words">
                            {rec.bankDetails?.bankName || 'UPI'} · {rec.paymentMode}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleOpenInspector(rec)}
                              data-tahoe-tooltip="Inspect Payslip"
                              aria-label={`Inspect payslip for ${rec.staffName}`}
                              className="tahoe-touch-target relative p-1.5 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.08] cursor-pointer"
                            >
                              <ListChecks className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePrintPayslip(rec)}
                              data-tahoe-tooltip="Print Payslip"
                              aria-label={`Print payslip for ${rec.staffName}`}
                              className="tahoe-touch-target relative p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-white/[0.08] cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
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

          {/* Right Operational Slate Inspector: Payslip, Adjustments & Disbursement */}
          <SalonSplitInspector
            isOpen={isRightInspectorOpen}
            panelKey={selectedRecord ? `payroll-slip-${selectedRecord._id}` : null}
            onClose={() => setSelectedRecord(null)}
            surface="glass"
            size="wide"
            ariaLabel="Payslip and Disbursement Inspector"
          >
            {selectedRecord && (
              <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
                {/* Seamless Borderless Slate Header */}
                <div className="px-4 pt-4 pb-2.5 flex items-start justify-between gap-2 shrink-0">
                  <div className="min-w-0">
                    <h3 className="text-[13.5px] font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                      {selectedRecord.staffName}
                    </h3>
                    <p className="text-[11px] text-teal-700 dark:text-teal-400 whitespace-normal break-words leading-snug">
                      {selectedRecord.role} · {formatPayrollMonthLabel(selectedRecord.month)}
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

                <div className="px-4 pb-2.5 shrink-0">
                  <SalonSegmentedControl
                    layoutId={`payroll-inspector-tabs-${selectedRecord._id}`}
                    ariaLabel="Payslip inspector tabs"
                    compact={false}
                    equalWidth={true}
                    className="w-full"
                    value={inspectorTab}
                    onChange={setInspectorTab}
                    options={[
                      { value: 'payslip', label: 'Payslip & Splits' },
                      { value: 'disburse', label: 'Adjust & Disburse' },
                    ]}
                  />
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none px-4 pb-3 space-y-2.5">
                  {inspectorTab === 'payslip' ? (
                    <>
                      {/* Indian Payslip Breakdown */}
                      <div className="p-3 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/10 space-y-1.5 text-[11px] tabular-nums">
                        <div className="flex items-center justify-between font-bold text-slate-800 dark:text-slate-200 pb-1 border-b border-slate-200/70 dark:border-white/10">
                          <span>Indian Statutory Earnings &amp; Deductions</span>
                          <span className={`text-[10px] px-1.5 py-0.5 rounded-md border ${getPayrollStatusBadge(selectedRecord.status).cls}`}>
                            {getPayrollStatusBadge(selectedRecord.status).label}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">Basic Wage (50% Statutory)</span>
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            ₹{selectedRecord.basicWage.toLocaleString('en-IN')}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">HRA + Special Allowances</span>
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            ₹{(selectedRecord.hraAllowance + selectedRecord.otherAllowance).toLocaleString('en-IN')}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">
                            Service Comm ({selectedRecord.serviceCommissionRate}% · {selectedRecord.serviceCount})
                          </span>
                          <span className="font-semibold text-teal-700 dark:text-teal-400">
                            +₹{selectedRecord.serviceCommissionEarned.toLocaleString('en-IN')}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">
                            Retail Product Comm ({selectedRecord.productCommissionRate > 0 ? `${selectedRecord.productCommissionRate}% · ` : ''}{selectedRecord.productCount})
                          </span>
                          <span className="font-semibold text-teal-700 dark:text-teal-400">
                            +₹{selectedRecord.productCommissionEarned.toLocaleString('en-IN')}
                          </span>
                        </div>
                        {(selectedRecord.overtimePay > 0 || selectedRecord.bonus > 0) && (
                          <div className="flex justify-between">
                            <span className="text-slate-500">2x Overtime ({selectedRecord.overtimeHours}h) &amp; Bonus</span>
                            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                              +₹{(selectedRecord.overtimePay + selectedRecord.bonus).toLocaleString('en-IN')}
                            </span>
                          </div>
                        )}
                        <div className="pt-1 border-t border-slate-200/70 dark:border-white/10 space-y-1 text-rose-700 dark:text-rose-400">
                          <div className="flex justify-between">
                            <span>Professional Tax / EPF / ESIC</span>
                            <span>
                              -₹{(selectedRecord.professionalTax + selectedRecord.epfEmployee + selectedRecord.esicEmployee).toLocaleString('en-IN')}
                            </span>
                          </div>
                          {(selectedRecord.tdsAmount > 0 || selectedRecord.lopDeduction > 0 || selectedRecord.advanceDeduction > 0) && (
                            <div className="flex justify-between">
                              <span>TDS ({selectedRecord.tdsRate}%) · LOP ({selectedRecord.lopDays}d) · Adv</span>
                              <span>
                                -₹{(selectedRecord.tdsAmount + selectedRecord.lopDeduction + selectedRecord.advanceDeduction).toLocaleString('en-IN')}
                              </span>
                            </div>
                          )}
                        </div>
                        <div className="flex justify-between pt-1.5 border-t border-slate-200/80 dark:border-white/10 text-xs font-bold text-slate-900 dark:text-white">
                          <span>Net Take-Home Payable</span>
                          <span className="text-teal-700 dark:text-teal-300">
                            ₹{selectedRecord.netPayable.toLocaleString('en-IN')}
                          </span>
                        </div>
                      </div>

                      {/* Bank / UPI Info */}
                      <div className="p-3 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/10 space-y-1 text-[11px]">
                        <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                          <Building2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                          <span>Payout Destination &amp; Statutory ID</span>
                        </div>
                        <div className="flex justify-between tabular-nums">
                          <span className="text-slate-500">{selectedRecord.bankDetails?.bankName || 'Bank'}</span>
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {selectedRecord.bankDetails?.accountNumber || '-'} ({selectedRecord.bankDetails?.ifscCode || '-'})
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">UPI / PAN</span>
                          <span className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                            {selectedRecord.bankDetails?.upiId || '-'} · {selectedRecord.panNumber || '-'}
                          </span>
                        </div>
                        {selectedRecord.transactionRef && (
                          <div className="flex justify-between text-emerald-700 dark:text-emerald-400 font-semibold tabular-nums pt-1 border-t border-slate-200/70 dark:border-white/10">
                            <span>Settled UTR / Ref</span>
                            <span>{selectedRecord.transactionRef}</span>
                          </div>
                        )}
                      </div>

                      {/* Item-Level Commission Attribution */}
                      <div className="p-3 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/10 space-y-1.5">
                        <div className="text-[11px] font-bold text-slate-800 dark:text-slate-200 flex items-center justify-between">
                          <span>Attributed Service &amp; Retail Lines</span>
                          <span className="tabular-nums text-slate-500">{selectedRecord.attributedItems?.length || 0} items</span>
                        </div>
                        {selectedRecord.attributedItems && selectedRecord.attributedItems.length > 0 ? (
                          <div className="max-h-36 overflow-y-auto overscroll-contain scrollbar-none space-y-1 text-[10.5px] tabular-nums">
                            {selectedRecord.attributedItems.map((it, idx) => (
                              <div
                                key={`${it.invoiceId}-${idx}`}
                                className="flex items-center justify-between gap-2 py-1 border-b border-slate-200/50 dark:border-white/[0.06] last:border-b-0"
                              >
                                <div className="min-w-0">
                                  <div className="font-semibold text-slate-800 dark:text-slate-200 whitespace-normal break-words">
                                    {it.itemName}
                                  </div>
                                  <div className="text-slate-400">
                                    {it.invoiceId} · {it.itemType === 'product' ? 'Retail' : 'Service'} ({it.rate}%)
                                  </div>
                                </div>
                                <div className="text-right shrink-0">
                                  <div className="font-bold text-teal-700 dark:text-teal-400">+₹{it.commission.toLocaleString('en-IN')}</div>
                                  <div className="text-slate-400">on ₹{it.amount.toLocaleString('en-IN')}</div>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-[10.5px] text-slate-500">
                            No completed POS lines or treatments attributed yet this month.
                          </p>
                        )}
                      </div>
                    </>
                  ) : (
                    <form id="payroll-disburse-form" onSubmit={handleDisbursePayout} className="space-y-2.5">
                      {selectedRecord.status === 'paid' && (
                        <div className="p-2.5 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-[11px] text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
                          <span>Payslip settled &amp; locked to Expense ledger.</span>
                          <button
                            type="button"
                            onClick={() => handleSaveAdjustments('approved')}
                            className="font-bold underline shrink-0 cursor-pointer"
                          >
                            Reopen
                          </button>
                        </div>
                      )}

                      <div className="grid grid-cols-1 min-[340px]:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                            Bonus / Incentive (₹)
                          </label>
                          <input
                            type="number"
                            min="0"
                            disabled={selectedRecord.status === 'paid'}
                            value={adjustForm.bonus}
                            onChange={(e) => setAdjustForm((p) => ({ ...p, bonus: Number(e.target.value) }))}
                            className="w-full min-h-[40px] md:min-h-0 h-auto md:h-9 px-3 rounded-xl text-base md:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 tabular-nums text-slate-900 dark:text-white disabled:opacity-60"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                            Advance Recovery (₹)
                          </label>
                          <input
                            type="number"
                            min="0"
                            disabled={selectedRecord.status === 'paid'}
                            value={adjustForm.advanceDeduction}
                            onChange={(e) => setAdjustForm((p) => ({ ...p, advanceDeduction: Number(e.target.value) }))}
                            className="w-full min-h-[40px] md:min-h-0 h-auto md:h-9 px-3 rounded-xl text-base md:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 tabular-nums text-slate-900 dark:text-white disabled:opacity-60"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                            2x Overtime Pay (₹)
                          </label>
                          <input
                            type="number"
                            min="0"
                            disabled={selectedRecord.status === 'paid'}
                            value={adjustForm.overtimePay}
                            onChange={(e) => setAdjustForm((p) => ({ ...p, overtimePay: Number(e.target.value) }))}
                            className="w-full min-h-[40px] md:min-h-0 h-auto md:h-9 px-3 rounded-xl text-base md:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 tabular-nums text-slate-900 dark:text-white disabled:opacity-60"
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
                            disabled={selectedRecord.status === 'paid'}
                            value={adjustForm.tdsRate}
                            onChange={(e) => setAdjustForm((p) => ({ ...p, tdsRate: Number(e.target.value) }))}
                            className="w-full min-h-[40px] md:min-h-0 h-auto md:h-9 px-3 rounded-xl text-base md:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 tabular-nums text-slate-900 dark:text-white disabled:opacity-60"
                          />
                        </div>
                      </div>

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

                      {selectedRecord.status !== 'paid' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSaveAdjustments('approved')}
                          className="w-full min-h-[40px] md:min-h-0 h-auto md:h-8 rounded-xl bg-white/85 hover:bg-white dark:bg-white/[0.08] border border-slate-200/85 dark:border-white/10 text-xs font-semibold text-slate-800 dark:text-slate-200 transition cursor-pointer"
                        >
                          Save Adjustments &amp; Approve
                        </button>
                      )}

                      <div className="pt-2 border-t border-slate-200/70 dark:border-white/10 space-y-2">
                        <div className="grid grid-cols-1 min-[340px]:grid-cols-2 gap-2.5">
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
                              className="w-full min-h-[40px] md:min-h-0 h-auto md:h-9 px-2.5 rounded-xl text-base md:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white cursor-pointer"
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
                              className="w-full min-h-[40px] md:min-h-0 h-auto md:h-9 px-3 rounded-xl text-base md:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 tabular-nums text-slate-900 dark:text-white"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                            Disbursement Note
                          </label>
                          <textarea
                            rows={2}
                            placeholder="Settlement remarks for expense ledger"
                            value={adjustForm.notes}
                            onChange={(e) => setAdjustForm((p) => ({ ...p, notes: e.target.value }))}
                            className="w-full px-3 py-2 rounded-xl text-base md:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white resize-none"
                          />
                        </div>
                      </div>
                    </form>
                  )}
                </div>

                {/* Seamless Borderless Slate Footer */}
                <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 shrink-0 !bg-transparent !border-t-0">
                  <button
                    type="button"
                    onClick={() => handlePrintPayslip(selectedRecord)}
                    className="min-h-[40px] md:min-h-0 h-auto md:h-8 px-3 rounded-xl bg-white/80 hover:bg-white dark:bg-white/[0.06] dark:hover:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Payslip</span>
                  </button>
                  {inspectorTab === 'payslip' ? (
                    <button
                      type="button"
                      onClick={() => setInspectorTab('disburse')}
                      className="min-h-[40px] md:min-h-0 h-auto md:h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition cursor-pointer ml-auto"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{selectedRecord.status === 'paid' ? 'View Settlement' : 'Settle & Pay'}</span>
                    </button>
                  ) : (
                    <button
                      type="submit"
                      form="payroll-disburse-form"
                      disabled={isBusy}
                      className="min-h-[40px] md:min-h-0 h-auto md:h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition cursor-pointer disabled:opacity-60 ml-auto"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {isBusy
                          ? 'Disbursing'
                          : selectedRecord.status === 'paid'
                          ? 'Update Settlement'
                          : 'Disburse & Log Expense'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </SalonSplitInspector>
        </div>
      </MotionConfig>
    </div>
  );
};

export default SalonPayrollView;
