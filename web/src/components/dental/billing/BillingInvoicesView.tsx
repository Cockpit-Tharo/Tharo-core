'use client';

import React, { useState, useMemo, useCallback, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  CreditCard,
  Printer,
  Send,
  Link2,
  Trash2,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  X,
  Download,
  ChevronDown,
  Plus,
  QrCode,
  FileText,
  MessageCircle,
  Sparkles,
  Receipt
} from 'lucide-react';
import { Tenant } from '@/types';
import {
  DentalInvoice,
  DentalTreatmentPlan,
  DentalTreatmentPhaseStatus,
  DentalInvoiceInstallment,
  DentalBranch,
  PosPrefillPayload
} from '@/types/dental';
import { apiClient } from '@/lib/api';
import { generateUpiUri, generateQrMatrix } from '@/lib/qrCode';
import {
  SHEET_SPRING,
  DENTAL_INPUT_CLASS,
  DENTAL_CHECKBOX_CLASS,
  DENTAL_ROW_CTA_CLASS,
  downloadCsvFile,
  useEscapeKey,
  printDentalDocument
} from '@/components/dental/shared/DentalMotionAndUI';
import { DentalSelect } from '@/components/dental/shared/DentalSelect';
import { DentalSplitInspector } from '@/components/dental/shared/DentalInspectorContext';
import { DentalActionMenu, DentalActionMenuItem } from '@/components/dental/shared/DentalActionPopover';

export interface BillingInvoicesViewProps {
  tenant?: Tenant | null;
  branchId?: string;
  currentBranch?: DentalBranch | null;
  invoices: DentalInvoice[];
  treatmentPlans: DentalTreatmentPlan[];
  loading?: boolean;
  onRefresh: () => void;
  onOpenPosWithPrefill: (payload: PosPrefillPayload) => void;
  onNavigateToPos: () => void;
  onOpenWhatsApp?: (patient: { name: string; phone: string }) => void;
  onShowNotice?: (type: 'success' | 'error', text: string, url?: string) => void;
}

type InvoiceStatusFilter = 'all' | 'pending' | 'partial' | 'paid';
type InspectorMode = 'details' | 'collect' | 'installments';

function formatIsoDate(value?: string | Date): string {
  if (!value) return '';
  if (typeof value === 'string') return value.split('T')[0];
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().split('T')[0];
}

function formatDisplayDate(value?: string | Date): string {
  if (!value) return 'Not dated';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

function getPhaseLabel(status: DentalTreatmentPhaseStatus): string {
  switch (status) {
    case 'approved':
      return 'Approved';
    case 'in_progress':
      return 'In Progress';
    case 'completed':
      return 'Completed';
    case 'proposed':
    default:
      return 'Proposed';
  }
}

export const BillingInvoicesView: React.FC<BillingInvoicesViewProps> = ({
  tenant,
  branchId,
  currentBranch,
  invoices,
  treatmentPlans,
  loading = false,
  onRefresh,
  onOpenPosWithPrefill,
  onNavigateToPos,
  onOpenWhatsApp,
  onShowNotice
}) => {
  const isClient = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  // Local fallback notice when parent doesn't supply onShowNotice
  const [localNotice, setLocalNotice] = useState<{
    type: 'success' | 'error';
    text: string;
    url?: string;
  } | null>(null);

  const notify = useCallback(
    (type: 'success' | 'error', text: string, url?: string) => {
      if (onShowNotice) {
        onShowNotice(type, text, url);
      } else {
        setLocalNotice({ type, text, url });
        setTimeout(() => {
          setLocalNotice(prev => (prev?.text === text ? null : prev));
        }, 4500);
      }
    },
    [onShowNotice]
  );

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<InvoiceStatusFilter>('all');
  const [dateFilter, setDateFilter] = useState('');
  const [isPlansExpanded, setIsPlansExpanded] = useState(true);

  // Selection & Batch Delete
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<string[]>([]);
  const [isBatchDeleteOpen, setIsBatchDeleteOpen] = useState(false);
  const [isBatchDeleting, setIsBatchDeleting] = useState(false);
  const [showTallyMenu, setShowTallyMenu] = useState(false);
  const [isExportingTally, setIsExportingTally] = useState(false);

  // Busy IDs
  const [planBusyId, setPlanBusyId] = useState<string | null>(null);
  const [invoiceBusyId, setInvoiceBusyId] = useState<string | null>(null);

  // Split Inspector State
  const [inspectorInvoiceId, setInspectorInvoiceId] = useState<string | null>(null);
  const [inspectorFallbackInvoice, setInspectorFallbackInvoice] = useState<DentalInvoice | null>(null);
  const [inspectorMode, setInspectorMode] = useState<InspectorMode>('details');

  // Collect Payment Form State inside Inspector
  const [collectAmount, setCollectAmount] = useState<number>(0);
  const [collectMode, setCollectMode] = useState<'upi' | 'cash' | 'card' | 'insurance'>('upi');
  const [collectRef, setCollectRef] = useState('');
  const [customUpiVpa, setCustomUpiVpa] = useState('');
  const [isRecordingPayment, setIsRecordingPayment] = useState(false);
  const [isDispatchingWhatsApp, setIsDispatchingWhatsApp] = useState(false);

  // EMI Installment Drafts inside Inspector
  const [installmentDrafts, setInstallmentDrafts] = useState<DentalInvoiceInstallment[]>([]);
  const [isSavingInstallments, setIsSavingInstallments] = useState(false);

  useEscapeKey(() => {
    if (!isBatchDeleting) setIsBatchDeleteOpen(false);
  }, isBatchDeleteOpen);

  const inspectorInvoice = useMemo(() => {
    if (!inspectorInvoiceId) return null;
    return (
      invoices.find(inv => inv._id === inspectorInvoiceId) ||
      (inspectorFallbackInvoice?._id === inspectorInvoiceId ? inspectorFallbackInvoice : null)
    );
  }, [inspectorInvoiceId, invoices, inspectorFallbackInvoice]);

  const branchVpa = useMemo(() => {
    const tenantTyped = tenant as unknown as {
      upiVpa?: string;
      paymentGateways?: { upiDirect?: { vpa?: string } };
      paymentConnectors?: { upiDirect?: { vpa?: string } };
    } | null;
    return (
      customUpiVpa.trim() ||
      currentBranch?.upiVpa ||
      tenantTyped?.upiVpa ||
      tenantTyped?.paymentGateways?.upiDirect?.vpa ||
      tenantTyped?.paymentConnectors?.upiDirect?.vpa ||
      ''
    );
  }, [customUpiVpa, currentBranch, tenant]);

  const clinicDisplayName = currentBranch?.legalEntityName || currentBranch?.name || tenant?.name || 'Dental Clinic';
  const clinicAddress = [currentBranch?.address, currentBranch?.city, currentBranch?.state, currentBranch?.pincode]
    .filter(Boolean)
    .join(', ');
  const clinicReg = currentBranch?.clinicRegNumber || currentBranch?.stateLicenceNumber || '';
  const clinicGstin = currentBranch?.gstin || '';

  // Filtered invoices
  const filteredInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return invoices.filter(inv => {
      if (statusFilter !== 'all' && inv.status !== statusFilter) return false;
      if (dateFilter) {
        const invDateStr = formatIsoDate(inv.date);
        if (!invDateStr.startsWith(dateFilter)) return false;
      }
      if (!q) return true;
      const proceduresText = (inv.lineItems || []).map(li => li.description).join(' ').toLowerCase();
      return (
        (inv.invoiceNumber || '').toLowerCase().includes(q) ||
        (inv.patientName || '').toLowerCase().includes(q) ||
        (inv.patientPhone || '').toLowerCase().includes(q) ||
        (inv.doctorName || '').toLowerCase().includes(q) ||
        proceduresText.includes(q)
      );
    });
  }, [invoices, statusFilter, dateFilter, searchQuery]);

  // Multi-select helpers
  const visibleIds = useMemo(() => filteredInvoices.map(i => i._id), [filteredInvoices]);
  const isAllSelected =
    visibleIds.length > 0 && visibleIds.every(id => selectedInvoiceIds.includes(id));
  const isSomeSelected = selectedInvoiceIds.length > 0 && !isAllSelected;

  const toggleSelectInvoice = (id: string) => {
    setSelectedInvoiceIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedInvoiceIds(prev => prev.filter(id => !visibleIds.includes(id)));
    } else {
      setSelectedInvoiceIds(prev => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  // Seed EMI drafts helper
  const initInstallmentDrafts = (inv: DentalInvoice) => {
    if (inv.installments && inv.installments.length > 0) {
      setInstallmentDrafts(inv.installments.map(item => ({ ...item })));
    } else {
      const due = inv.pendingDue > 0 ? inv.pendingDue : inv.grandTotal;
      const half = Math.floor(due / 2);
      const today = new Date();
      const nextMonth = new Date(today);
      nextMonth.setMonth(nextMonth.getMonth() + 1);
      setInstallmentDrafts([
        {
          title: 'Milestone 1',
          amount: due - half,
          dueDate: today.toISOString().split('T')[0],
          status: 'pending'
        },
        {
          title: 'Milestone 2',
          amount: half,
          dueDate: nextMonth.toISOString().split('T')[0],
          status: 'pending'
        }
      ]);
    }
  };

  const openInspector = (inv: DentalInvoice, mode: InspectorMode) => {
    setInspectorInvoiceId(inv._id);
    setInspectorFallbackInvoice(inv);
    setInspectorMode(mode);
    setCollectAmount(inv.pendingDue > 0 ? inv.pendingDue : 0);
    setCollectRef('');
    initInstallmentDrafts(inv);
  };

  const closeInspector = () => {
    setInspectorInvoiceId(null);
    setInspectorFallbackInvoice(null);
  };

  // Treatment Plan Handlers
  const handlePlanPhaseChange = async (planId: string, phaseStatus: DentalTreatmentPhaseStatus) => {
    setPlanBusyId(planId);
    try {
      await apiClient(`/api/dental/treatment-plans/${planId}/phase`, {
        method: 'PATCH',
        body: JSON.stringify({ phaseStatus })
      });
      notify('success', `Treatment plan marked as ${getPhaseLabel(phaseStatus)}`);
      onRefresh();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Failed to update treatment phase');
    } finally {
      setPlanBusyId(null);
    }
  };

  const handleSendPlanEstimate = async (planId: string) => {
    setPlanBusyId(planId);
    try {
      const res = await apiClient<{ dispatchedLive?: boolean; pdfUrl?: string }>(
        `/api/dental/treatment-plans/${planId}/send-estimate`,
        {
          method: 'POST',
          body: JSON.stringify({})
        }
      );
      notify(
        'success',
        res?.dispatchedLive
          ? 'Treatment estimate PDF dispatched via WhatsApp'
          : 'Treatment estimate PDF generated and queued',
        res?.pdfUrl
      );
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Could not dispatch estimate PDF');
    } finally {
      setPlanBusyId(null);
    }
  };

  const handleConvertPlanToInvoice = async (planId: string) => {
    setPlanBusyId(planId);
    try {
      const res = await apiClient<{ invoice?: DentalInvoice }>(
        `/api/dental/treatment-plans/${planId}/convert-invoice`,
        {
          method: 'POST',
          body: JSON.stringify({
            branchId: branchId && branchId !== 'all' ? branchId : 'branch_calicut'
          })
        }
      );
      if (res?.invoice) {
        notify('success', `Converted treatment plan to Invoice ${res.invoice.invoiceNumber}`);
        openInspector(res.invoice, 'details');
      } else {
        notify('success', 'Converted treatment plan to invoice');
      }
      onRefresh();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Could not convert treatment plan to invoice');
    } finally {
      setPlanBusyId(null);
    }
  };

  const handleDeletePlan = async (planId: string) => {
    setPlanBusyId(planId);
    try {
      await apiClient(`/api/dental/treatment-plans/${planId}`, { method: 'DELETE' });
      notify('success', 'Treatment plan deleted');
      onRefresh();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Could not delete treatment plan');
    } finally {
      setPlanBusyId(null);
    }
  };

  const handleCheckoutPlanInPos = (plan: DentalTreatmentPlan) => {
    const unbilledItems = (plan.items || []).filter(item => item.phaseStatus !== 'completed' && !item.invoiceId);
    const itemsToLoad = unbilledItems.length > 0 ? unbilledItems : plan.items || [];
    onOpenPosWithPrefill({
      customerId: plan.customerId,
      patientName: plan.patientName,
      patientPhone: plan.patientPhone,
      doctorId: plan.doctorId,
      doctorName: plan.doctorName,
      treatmentPlanId: plan._id,
      treatmentPlanItemIds: itemsToLoad.map(i => i._id || i.id || '').filter(Boolean),
      notes: plan.notes,
      items: itemsToLoad.map(item => ({
        procedureCode: item.procedureCode || 'TREATMENT',
        procedureName: item.description,
        toothNumbers: item.toothNumbers || (item.toothNumber ? [item.toothNumber] : []),
        unitPrice: Number(item.unitPrice || 0),
        discount: Number(item.discount || 0),
        quantity: 1
      }))
    });
  };

  // Invoice Actions
  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectorInvoice || collectAmount <= 0) {
      notify('error', 'Enter a payment amount greater than zero');
      return;
    }
    setIsRecordingPayment(true);
    try {
      const res = await apiClient<{ invoice?: DentalInvoice }>(
        `/api/dental/invoices/${inspectorInvoice._id}/payment`,
        {
          method: 'POST',
          body: JSON.stringify({
            amount: Math.min(inspectorInvoice.pendingDue, collectAmount),
            mode: collectMode,
            transactionRef: collectRef.trim() || undefined
          })
        }
      );
      if (res?.invoice) {
        setInspectorFallbackInvoice(res.invoice);
        setCollectAmount(res.invoice.pendingDue || 0);
        if (res.invoice.pendingDue <= 0) {
          setInspectorMode('details');
        }
      }
      setCollectRef('');
      notify('success', `Recorded payment for ${inspectorInvoice.invoiceNumber}`);
      onRefresh();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Could not record payment');
    } finally {
      setIsRecordingPayment(false);
    }
  };

  const handleGeneratePaymentLink = async (inv: DentalInvoice, installmentIndex?: number) => {
    setInvoiceBusyId(inv._id);
    try {
      const res = await apiClient<{ paymentLinkUrl?: string; invoice?: DentalInvoice }>(
        `/api/dental/invoices/${inv._id}/payment-link`,
        {
          method: 'POST',
          body: JSON.stringify({
            ...(installmentIndex !== undefined ? { installmentIndex } : {}),
            sendWhatsApp: true
          })
        }
      );
      if (res?.invoice) {
        if (inspectorInvoiceId === inv._id) {
          setInspectorFallbackInvoice(res.invoice);
          setInstallmentDrafts(res.invoice.installments || []);
        }
      }
      notify(
        'success',
        `Payment link generated and sent for ${inv.invoiceNumber}`,
        res?.paymentLinkUrl
      );
      onRefresh();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Failed to generate payment link');
    } finally {
      setInvoiceBusyId(null);
    }
  };

  const handleSendWhatsAppPdf = async (inv: DentalInvoice) => {
    setIsDispatchingWhatsApp(true);
    setInvoiceBusyId(inv._id);
    try {
      const res = await apiClient<{ invoiceNumber?: string; pdfUrl?: string }>(
        `/api/dental/invoices/${inv._id}/send-whatsapp`,
        { method: 'POST' }
      );
      notify(
        'success',
        `Invoice ${res?.invoiceNumber || inv.invoiceNumber} PDF sent to ${inv.patientPhone}`,
        res?.pdfUrl
      );
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Could not send invoice PDF on WhatsApp');
    } finally {
      setIsDispatchingWhatsApp(false);
      setInvoiceBusyId(null);
    }
  };

  const handlePrintInvoice = (inv: DentalInvoice) => {
    openInspector(inv, 'details');
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          printDentalDocument();
        });
      });
    }
  };

  const handleDeleteSingleInvoice = async (inv: DentalInvoice) => {
    setInvoiceBusyId(inv._id);
    try {
      await apiClient(`/api/dental/invoices/${inv._id}`, { method: 'DELETE' });
      setSelectedInvoiceIds(prev => prev.filter(id => id !== inv._id));
      if (inspectorInvoiceId === inv._id) closeInspector();
      notify('success', `Deleted invoice ${inv.invoiceNumber}`);
      onRefresh();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Could not delete invoice');
    } finally {
      setInvoiceBusyId(null);
    }
  };

  const handleBatchDeleteInvoices = async () => {
    if (selectedInvoiceIds.length === 0) return;
    setIsBatchDeleting(true);
    try {
      await apiClient('/api/dental/invoices/batch-delete', {
        method: 'POST',
        body: JSON.stringify({ ids: selectedInvoiceIds })
      });
      const deletedCount = selectedInvoiceIds.length;
      if (inspectorInvoiceId && selectedInvoiceIds.includes(inspectorInvoiceId)) {
        closeInspector();
      }
      setSelectedInvoiceIds([]);
      setIsBatchDeleteOpen(false);
      notify('success', `Deleted ${deletedCount} selected invoices`);
      onRefresh();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Could not delete selected invoices');
    } finally {
      setIsBatchDeleting(false);
    }
  };

  // EMI Installment Builders
  const handlePresetInstallments = (count: number) => {
    if (!inspectorInvoice) return;
    const target = inspectorInvoice.pendingDue > 0 ? inspectorInvoice.pendingDue : inspectorInvoice.grandTotal;
    const basePart = Math.floor(target / count);
    const remainder = target - basePart * count;
    const rows: DentalInvoiceInstallment[] = Array.from({ length: count }).map((_, idx) => {
      const due = new Date();
      due.setMonth(due.getMonth() + idx);
      return {
        title: `Milestone ${idx + 1}`,
        amount: idx === 0 ? basePart + remainder : basePart,
        dueDate: due.toISOString().split('T')[0],
        status: 'pending'
      };
    });
    setInstallmentDrafts(rows);
  };

  const handleSaveInstallments = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectorInvoice) return;
    setIsSavingInstallments(true);
    try {
      const res = await apiClient<{ invoice?: DentalInvoice }>(
        `/api/dental/invoices/${inspectorInvoice._id}/installments`,
        {
          method: 'PUT',
          body: JSON.stringify({ installments: installmentDrafts })
        }
      );
      if (res?.invoice) {
        setInspectorFallbackInvoice(res.invoice);
        setInstallmentDrafts(res.invoice.installments || []);
      }
      notify('success', `Saved EMI milestones for ${inspectorInvoice.invoiceNumber}`);
      onRefresh();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Could not save EMI schedule');
    } finally {
      setIsSavingInstallments(false);
    }
  };

  // CSV Export
  const handleExportCsv = () => {
    downloadCsvFile(
      `dental_invoices_${new Date().toISOString().split('T')[0]}.csv`,
      [
        'Invoice Number',
        'Date',
        'Patient Name',
        'Patient Phone',
        'Doctor',
        'Procedures',
        'Grand Total',
        'Paid Amount',
        'Pending Due',
        'Status',
        'EMI Milestones'
      ],
      filteredInvoices.map(inv => [
        inv.invoiceNumber,
        formatIsoDate(inv.date),
        inv.patientName,
        inv.patientPhone,
        inv.doctorName,
        (inv.lineItems || []).map(li => li.description).join('; '),
        inv.grandTotal,
        inv.paidAmount,
        inv.pendingDue,
        inv.status,
        inv.installments?.length || 0
      ])
    );
    notify('success', `Exported ${filteredInvoices.length} invoices to CSV`);
  };

  interface TallyExportRow {
    voucherDate: string;
    invoiceNumber: string;
    voucherType: string;
    partyLedgerName: string;
    patientPhone: string;
    branchId: string;
    sacCode: string;
    particulars: string;
    taxableValue: number;
    cgstRate: number;
    cgstAmount: number;
    sgstRate: number;
    sgstAmount: number;
    igstAmount: number;
    grandTotal: number;
    paidAmount: number;
    pendingDue: number;
    status: string;
    paymentMode: string;
    paymentReference: string;
  }

  const handleTallyAccountingExport = async (
    format: 'tally' | 'zoho',
    gstMode: 'exempt' | 'taxable_18',
    outputType: 'csv' | 'xml' = 'csv'
  ) => {
    setShowTallyMenu(false);
    setIsExportingTally(true);
    try {
      const params = new URLSearchParams();
      params.set('format', format);
      params.set('gstMode', gstMode);
      const targetBranch = currentBranch?.id || currentBranch?.branchId;
      if (targetBranch) params.set('branchId', targetBranch);
      if (dateFilter && /^\d{4}-\d{2}$/.test(dateFilter)) {
        const [yStr, mStr] = dateFilter.split('-');
        const yNum = Number(yStr);
        const mNum = Number(mStr);
        const lastDay = new Date(yNum, mNum, 0).getDate();
        params.set('from', `${dateFilter}-01`);
        params.set('to', `${dateFilter}-${String(lastDay).padStart(2, '0')}`);
      }

      const res = await apiClient<{ success?: boolean; count?: number; rows?: TallyExportRow[] }>(
        `/api/dental/accounting/tally-export?${params.toString()}`
      );
      const rows = res?.rows || [];

      if (outputType === 'xml') {
        const escXml = (s: unknown) =>
          String(s ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
        const vouchers = rows
          .map(
            r => `<TALLYMESSAGE xmlns:UDF="TallyUDF">
  <VOUCHER VCHTYPE="${escXml(r.voucherType)}" ACTION="Create">
    <DATE>${escXml(r.voucherDate.replace(/-/g, ''))}</DATE>
    <VOUCHERNUMBER>${escXml(r.invoiceNumber)}</VOUCHERNUMBER>
    <PARTYLEDGERNAME>${escXml(r.partyLedgerName)}</PARTYLEDGERNAME>
    <NARRATION>${escXml(`${r.particulars} | SAC ${r.sacCode} | ${r.paymentMode.toUpperCase()} ${r.paymentReference}`.trim())}</NARRATION>
    <ALLLEDGERENTRIES.LIST>
      <LEDGERNAME>${escXml(r.partyLedgerName)}</LEDGERNAME>
      <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
      <AMOUNT>-${Number(r.grandTotal || 0).toFixed(2)}</AMOUNT>
    </ALLLEDGERENTRIES.LIST>
    <ALLLEDGERENTRIES.LIST>
      <LEDGERNAME>Dental Clinical Sales (SAC ${escXml(r.sacCode)})</LEDGERNAME>
      <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
      <AMOUNT>${Number(r.taxableValue || 0).toFixed(2)}</AMOUNT>
    </ALLLEDGERENTRIES.LIST>
  </VOUCHER>
</TALLYMESSAGE>`
          )
          .join('\n');
        const xmlBody = `<?xml version="1.0" encoding="UTF-8"?>\n<ENVELOPE>\n<HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER>\n<BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>Vouchers</REPORTNAME></REQUESTDESC><REQUESTDATA>\n${vouchers}\n</REQUESTDATA></IMPORTDATA></BODY>\n</ENVELOPE>`;
        const blob = new Blob([xmlBody], { type: 'application/xml;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `dental_tally_${gstMode}_${new Date().toISOString().split('T')[0]}.xml`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
        notify('success', `Exported ${rows.length} voucher(s) to Tally Prime XML`);
      } else {
        downloadCsvFile(
          `dental_${format}_${gstMode}_${new Date().toISOString().split('T')[0]}.csv`,
          [
            'Voucher Date',
            'Invoice Number',
            'Voucher Type',
            'Party Ledger',
            'Patient Phone',
            'SAC Code',
            'Particulars',
            'Taxable Value',
            'CGST %',
            'CGST Amt',
            'SGST %',
            'SGST Amt',
            'Grand Total',
            'Paid Amount',
            'Pending Due',
            'Status',
            'Payment Mode',
            'Ref'
          ],
          rows.map(r => [
            r.voucherDate,
            r.invoiceNumber,
            r.voucherType,
            r.partyLedgerName,
            r.patientPhone,
            r.sacCode,
            r.particulars,
            r.taxableValue,
            r.cgstRate,
            r.cgstAmount,
            r.sgstRate,
            r.sgstAmount,
            r.grandTotal,
            r.paidAmount,
            r.pendingDue,
            r.status,
            r.paymentMode,
            r.paymentReference
          ])
        );
        notify('success', `Exported ${rows.length} GST ledger row(s) (${format.toUpperCase()} · SAC 999312)`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Accounting export failed';
      notify('error', msg);
    } finally {
      setIsExportingTally(false);
    }
  };

  // Dynamic UPI QR inside Collect mode & Printable A4
  const collectUpiUri = useMemo(() => {
    if (!inspectorInvoice || !branchVpa || collectAmount <= 0) return '';
    return generateUpiUri({
      pa: branchVpa,
      pn: clinicDisplayName,
      am: collectAmount,
      tn: `${inspectorInvoice.invoiceNumber} - ${inspectorInvoice.patientName}`
    });
  }, [inspectorInvoice, branchVpa, collectAmount, clinicDisplayName]);

  const collectQrMatrix = useMemo(
    () => (collectUpiUri ? generateQrMatrix(collectUpiUri) : []),
    [collectUpiUri]
  );

  const printBalanceUpiUri = useMemo(() => {
    if (!inspectorInvoice || !branchVpa || inspectorInvoice.pendingDue <= 0) return '';
    return generateUpiUri({
      pa: branchVpa,
      pn: clinicDisplayName,
      am: inspectorInvoice.pendingDue,
      tn: `${inspectorInvoice.invoiceNumber} - ${inspectorInvoice.patientName}`
    });
  }, [inspectorInvoice, branchVpa, clinicDisplayName]);

  const printBalanceQrMatrix = useMemo(
    () => (printBalanceUpiUri ? generateQrMatrix(printBalanceUpiUri) : []),
    [printBalanceUpiUri]
  );

  const renderStatusText = (status: DentalInvoice['status']) => {
    if (status === 'paid') {
      return <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">Paid</span>;
    }
    if (status === 'partial') {
      return <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">Partial</span>;
    }
    return <span className="text-xs font-semibold text-rose-600 dark:text-rose-400">Pending</span>;
  };

  const renderInvoiceMenu = (inv: DentalInvoice): DentalActionMenuItem[] => [
    {
      id: 'collect-pos',
      label: 'Collect in POS',
      icon: <CreditCard className="w-3.5 h-3.5" />,
      hidden: inv.pendingDue <= 0,
      onClick: () => onOpenPosWithPrefill({ existingInvoiceId: inv._id })
    },
    {
      id: 'emi-schedule',
      label: 'Configure EMI Schedule',
      icon: <FileText className="w-3.5 h-3.5" />,
      onClick: () => openInspector(inv, 'installments')
    },
    {
      id: 'payment-link',
      label: 'Send Payment Link',
      icon: <Link2 className="w-3.5 h-3.5" />,
      hidden: inv.pendingDue <= 0,
      disabled: invoiceBusyId === inv._id,
      onClick: () => handleGeneratePaymentLink(inv)
    },
    {
      id: 'print-a4',
      label: 'Print A4 Receipt',
      icon: <Printer className="w-3.5 h-3.5" />,
      onClick: () => handlePrintInvoice(inv)
    },
    {
      id: 'whatsapp-pdf',
      label: 'Send WhatsApp PDF',
      icon: <Send className="w-3.5 h-3.5" />,
      disabled: invoiceBusyId === inv._id,
      onClick: () => handleSendWhatsAppPdf(inv)
    },
    {
      id: 'delete-invoice',
      label: 'Delete Invoice',
      icon: <Trash2 className="w-3.5 h-3.5" />,
      variant: 'danger',
      requireConfirm: true,
      confirmLabel: 'Confirm Delete',
      onClick: () => handleDeleteSingleInvoice(inv)
    }
  ];

  const renderPlanMenu = (plan: DentalTreatmentPlan): DentalActionMenuItem[] => [
    {
      id: 'approve',
      label: 'Approve Plan',
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
      hidden: plan.status === 'approved',
      disabled: planBusyId === plan._id,
      onClick: () => handlePlanPhaseChange(plan._id, 'approved')
    },
    {
      id: 'in-progress',
      label: 'Mark In Progress',
      icon: <Sparkles className="w-3.5 h-3.5" />,
      hidden: plan.status === 'in_progress',
      disabled: planBusyId === plan._id,
      onClick: () => handlePlanPhaseChange(plan._id, 'in_progress')
    },
    {
      id: 'complete',
      label: 'Mark Completed',
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
      hidden: plan.status === 'completed',
      disabled: planBusyId === plan._id,
      onClick: () => handlePlanPhaseChange(plan._id, 'completed')
    },
    {
      id: 'checkout-pos',
      label: 'Checkout in POS',
      icon: <CreditCard className="w-3.5 h-3.5" />,
      onClick: () => handleCheckoutPlanInPos(plan)
    },
    {
      id: 'convert-invoice',
      label: 'Convert to Invoice',
      icon: <Receipt className="w-3.5 h-3.5" />,
      disabled: planBusyId === plan._id,
      onClick: () => handleConvertPlanToInvoice(plan._id)
    },
    {
      id: 'send-estimate',
      label: 'Send Estimate PDF',
      icon: <Send className="w-3.5 h-3.5" />,
      disabled: planBusyId === plan._id,
      onClick: () => handleSendPlanEstimate(plan._id)
    },
    {
      id: 'delete-plan',
      label: 'Delete Plan',
      icon: <Trash2 className="w-3.5 h-3.5" />,
      variant: 'danger',
      requireConfirm: true,
      confirmLabel: 'Confirm Delete',
      onClick: () => handleDeletePlan(plan._id)
    }
  ];

  const renderPrintableSheet = () => {
    if (!isClient || typeof document === 'undefined' || !inspectorInvoice) return null;
    const inv = inspectorInvoice;
    return createPortal(
      <div className="hidden print:block dental-print-sheet bg-white text-slate-900 p-8 font-sans text-xs">
        <div className="flex justify-between items-start gap-6 pb-5 border-b border-slate-300">
          <div className="space-y-1 max-w-md">
            <h1 className="text-xl font-bold text-slate-900">{clinicDisplayName}</h1>
            <p className="text-xs font-semibold text-teal-700">{inv.doctorName}</p>
            {(clinicReg || clinicGstin) && (
              <div className="flex flex-wrap gap-3 text-[11px] text-slate-600 tabular-nums">
                {clinicReg && <span>Reg No: {clinicReg}</span>}
                {clinicGstin && <span>GSTIN: {clinicGstin}</span>}
              </div>
            )}
            {clinicAddress && <p className="text-[11px] text-slate-600">{clinicAddress}</p>}
            {currentBranch?.phone && (
              <p className="text-[11px] text-slate-600 tabular-nums">Phone: {currentBranch.phone}</p>
            )}
          </div>

          <div className="text-right space-y-1">
            <div className="text-sm font-bold text-slate-900">Clinical Tax Invoice and Receipt</div>
            <div className="text-xs text-slate-600 tabular-nums">
              Invoice No: <strong className="text-slate-900">{inv.invoiceNumber}</strong>
            </div>
            <div className="text-xs text-slate-600 tabular-nums">
              Date: {formatDisplayDate(inv.date)}
            </div>
            <div className="text-xs font-semibold text-teal-700">
              Status: {inv.status === 'paid' ? 'Paid in Full' : inv.status === 'partial' ? 'Partial Payment' : 'Pending'}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4 py-3.5 px-4 my-4 rounded-xl bg-slate-50 border border-slate-200">
          <div>
            <span className="text-[11px] text-slate-500 block">Patient Name</span>
            <span className="font-bold text-slate-900">{inv.patientName}</span>
          </div>
          <div>
            <span className="text-[11px] text-slate-500 block">Contact Number</span>
            <span className="font-semibold text-slate-800 tabular-nums">{inv.patientPhone}</span>
          </div>
          <div>
            <span className="text-[11px] text-slate-500 block">Treating Doctor</span>
            <span className="font-semibold text-slate-800">{inv.doctorName}</span>
          </div>
        </div>

        <table className="w-full text-left border-collapse border border-slate-200">
          <thead>
            <tr className="bg-slate-100 text-[11px] font-semibold text-slate-700 border-b border-slate-200">
              <th className="py-2 px-3 w-8">#</th>
              <th className="py-2 px-3">Procedure / Item</th>
              <th className="py-2 px-3 w-28">FDI Tooth #</th>
              <th className="py-2 px-3 w-14 text-right">Qty</th>
              <th className="py-2 px-3 w-24 text-right">Fee (₹)</th>
              <th className="py-2 px-3 w-20 text-right">Disc (₹)</th>
              <th className="py-2 px-3 w-24 text-right">Amount (₹)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {(inv.lineItems || []).map((li, idx) => (
              <tr key={`${li.procedureCode}-${idx}`}>
                <td className="py-2 px-3 tabular-nums text-slate-500">{idx + 1}</td>
                <td className="py-2 px-3 font-medium text-slate-900">{li.description || li.procedureCode}</td>
                <td className="py-2 px-3 tabular-nums text-slate-700">
                  {li.toothNumbers && li.toothNumbers.length > 0 ? `#${li.toothNumbers.join(', #')}` : 'General'}
                </td>
                <td className="py-2 px-3 text-right tabular-nums">{li.quantity || 1}</td>
                <td className="py-2 px-3 text-right tabular-nums">
                  ₹{Number(li.unitPrice || 0).toLocaleString('en-IN')}
                </td>
                <td className="py-2 px-3 text-right tabular-nums text-rose-700">
                  {li.discount > 0 ? `-₹${li.discount.toLocaleString('en-IN')}` : '0'}
                </td>
                <td className="py-2 px-3 text-right tabular-nums font-bold text-slate-900">
                  ₹{Number(li.netAmount || 0).toLocaleString('en-IN')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="flex justify-between items-start gap-6 mt-5 pt-4 border-t border-slate-200">
          <div>
            {inv.pendingDue > 0 && printBalanceQrMatrix.length > 0 ? (
              <div className="flex items-center gap-3 p-2.5 rounded-xl border border-slate-200 bg-slate-50">
                <div className="w-20 h-20 bg-white p-1 border border-slate-200 shrink-0">
                  <svg viewBox={`0 0 ${printBalanceQrMatrix.length} ${printBalanceQrMatrix.length}`} className="w-full h-full">
                    {printBalanceQrMatrix.map((row, r) =>
                      row.map((val, c) =>
                        val ? <rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill="#0f172a" /> : null
                      )
                    )}
                  </svg>
                </div>
                <div className="space-y-1 text-[11px]">
                  <div className="font-bold text-slate-800">Scan UPI for Balance Due</div>
                  <div className="text-slate-600">{branchVpa}</div>
                  <div className="font-bold tabular-nums text-slate-900">
                    ₹{inv.pendingDue.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-1 text-[11px] text-slate-600">
                <div className="font-semibold text-slate-800">Payment History</div>
                {(inv.payments || []).length > 0 ? (
                  inv.payments.map((p, idx) => (
                    <div key={idx} className="tabular-nums">
                      {String(p.mode).toUpperCase()}: ₹{Number(p.amount || 0).toLocaleString('en-IN')}
                      {p.transactionRef ? ` (Ref ${p.transactionRef})` : ''}
                    </div>
                  ))
                ) : (
                  <div>No payments recorded yet</div>
                )}
              </div>
            )}
          </div>

          <div className="w-64 space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="tabular-nums font-medium">
                ₹{Number(inv.totalAmount || inv.grandTotal).toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Healthcare GST (Exempt 0%)</span>
              <span className="tabular-nums font-medium">₹0.00</span>
            </div>
            {inv.discountTotal > 0 && (
              <div className="flex justify-between text-rose-700">
                <span>Discount</span>
                <span className="tabular-nums font-medium">-₹{inv.discountTotal.toLocaleString('en-IN')}</span>
              </div>
            )}
            <div className="flex justify-between pt-1.5 border-t border-slate-300 font-bold text-sm text-slate-900">
              <span>Grand Total</span>
              <span className="tabular-nums">₹{inv.grandTotal.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between text-emerald-700 font-semibold">
              <span>Amount Paid</span>
              <span className="tabular-nums">₹{inv.paidAmount.toLocaleString('en-IN')}</span>
            </div>
            {inv.pendingDue > 0 && (
              <div className="flex justify-between text-amber-700 font-bold">
                <span>Pending Due</span>
                <span className="tabular-nums">₹{inv.pendingDue.toLocaleString('en-IN')}</span>
              </div>
            )}
          </div>
        </div>

        {inv.notes && (
          <div className="mt-5 p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <div className="font-bold text-slate-800">Clinical Notes and Post-Op Care</div>
            <p className="text-xs text-slate-700 whitespace-pre-line">{inv.notes}</p>
          </div>
        )}

        <div className="mt-8 pt-6 border-t border-slate-200 flex justify-between items-end text-[11px] text-slate-500">
          <div>
            <p className="font-semibold text-slate-700">Thank you for visiting {clinicDisplayName}</p>
            {currentBranch?.phone && <p className="tabular-nums">Clinic Desk: {currentBranch.phone}</p>}
          </div>
          <div className="text-right space-y-1">
            <div className="h-8 border-b border-dashed border-slate-400 w-44 ml-auto" />
            <p className="font-bold text-slate-800">{inv.doctorName}</p>
            <p>Authorized Clinical Signatory</p>
          </div>
        </div>
      </div>,
      document.body
    );
  };

  const inputClass = DENTAL_INPUT_CLASS;

  const milestoneSum = installmentDrafts.reduce((sum, r) => sum + Number(r.amount || 0), 0);

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex items-start">
        <div className="flex-1 min-w-0">
          <div className="@container w-full min-w-0 space-y-4">
          {/* Local Notice fallback */}
          <AnimatePresence>
            {localNotice && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className={`px-4 py-2.5 rounded-2xl border text-xs font-medium flex items-center justify-between gap-2 ${
                  localNotice.type === 'success'
                    ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-200'
                    : 'bg-rose-50/90 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-800 dark:text-rose-200'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {localNotice.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span className="truncate">{localNotice.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setLocalNotice(null)}
                  className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
                  aria-label="Dismiss message"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Top Header */}
          <div className="flex flex-col @[640px]:flex-row @[640px]:items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                Dental Clinical Invoicing and Ledger
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Treatment plans, payment links, EMI milestone schedules, and clinical invoices
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 shrink-0">
              <div className="relative">
                <button
                  type="button"
                  disabled={isExportingTally}
                  onClick={() => setShowTallyMenu(prev => !prev)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-700 dark:text-zinc-200 font-semibold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  <span>{isExportingTally ? 'Exporting...' : 'GST / Tally Export'}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </button>

                {showTallyMenu && (
                  <div className="absolute right-0 mt-1.5 w-60 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] shadow-xl p-1.5 z-30 text-xs">
                    <button
                      type="button"
                      onClick={() => void handleTallyAccountingExport('tally', 'exempt', 'xml')}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/5 text-slate-800 dark:text-zinc-100 font-medium cursor-pointer flex items-center justify-between"
                    >
                      <span>Tally Prime XML (SAC 999312)</span>
                      <span className="text-[10px] text-teal-600 dark:text-teal-400 font-bold">XML</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleTallyAccountingExport('tally', 'exempt', 'csv')}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/5 text-slate-800 dark:text-zinc-100 font-medium cursor-pointer flex items-center justify-between"
                    >
                      <span>Tally CSV (Healthcare Exempt)</span>
                      <span className="text-[10px] text-slate-400 font-bold">0% GST</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleTallyAccountingExport('tally', 'taxable_18', 'csv')}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/5 text-slate-800 dark:text-zinc-100 font-medium cursor-pointer flex items-center justify-between"
                    >
                      <span>Cosmetic / Aligner GST CSV</span>
                      <span className="text-[10px] text-amber-600 dark:text-amber-400 font-bold">18% GST</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleTallyAccountingExport('zoho', 'exempt', 'csv')}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/5 text-slate-800 dark:text-zinc-100 font-medium cursor-pointer flex items-center justify-between"
                    >
                      <span>Zoho Books Accounting CSV</span>
                      <span className="text-[10px] text-slate-400 font-bold">ZOHO</span>
                    </button>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={handleExportCsv}
                className="hidden @[820px]:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-700 dark:text-zinc-200 font-semibold text-xs cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Invoices CSV</span>
              </button>

              <div className="@[820px]:hidden shrink-0">
                <DentalActionMenu
                  ariaLabel="More billing tools"
                  items={[
                    {
                      id: 'export-invoices-csv',
                      label: 'Export Invoices CSV',
                      icon: <Download className="w-3.5 h-3.5" />,
                      onClick: handleExportCsv
                    }
                  ]}
                />
              </div>

              <button
                type="button"
                onClick={onNavigateToPos}
                className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>New Bill in POS</span>
              </button>
            </div>
          </div>

          {/* Search & Filters Toolbar */}
          <div className="flex flex-col @[920px]:flex-row @[920px]:items-center justify-between gap-3 p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
              <div className="relative flex-1 min-w-[180px] max-w-sm">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search invoice #, patient, phone, doctor, or procedure"
                  className={`${DENTAL_INPUT_CLASS} pl-9`}
                />
              </div>

              <div className="flex items-center gap-1.5">
                <input
                  type="month"
                  value={dateFilter}
                  onChange={e => setDateFilter(e.target.value)}
                  aria-label="Filter invoices by month"
                  className="px-2.5 py-1.5 rounded-xl border border-slate-200/90 dark:border-white/12 bg-slate-50/90 dark:bg-[#24242B] text-xs text-slate-700 dark:text-zinc-200 tabular-nums focus:outline-none"
                />
                {dateFilter && (
                  <button
                    type="button"
                    onClick={() => setDateFilter('')}
                    className="px-2 py-1.5 rounded-xl text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between @[920px]:justify-end gap-2 min-w-0 max-w-full">
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#24242B] p-1 rounded-xl max-w-full overflow-x-auto scrollbar-none">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'pending', label: 'Pending' },
                    { id: 'partial', label: 'Partial' },
                    { id: 'paid', label: 'Paid' }
                  ] as const
                ).map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer whitespace-nowrap shrink-0 ${
                      statusFilter === tab.id
                        ? 'bg-white dark:bg-[#121216] text-teal-700 dark:text-teal-300 shadow-2xs font-semibold'
                        : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={onRefresh}
                className="p-2 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-600 dark:text-zinc-300 transition cursor-pointer shrink-0"
                title="Refresh Invoices"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Treatment Plans & Estimates (Flattened, single-surface cards) */}
          {treatmentPlans.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <button
                  type="button"
                  onClick={() => setIsPlansExpanded(prev => !prev)}
                  className="flex items-center gap-2 text-left cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  <h4 className="font-semibold text-xs text-slate-900 dark:text-white">
                    Treatment Plans and Estimates ({treatmentPlans.length})
                  </h4>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                      isPlansExpanded ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                <div className="text-xs tabular-nums text-slate-500 dark:text-zinc-400">
                  Pipeline{' '}
                  <strong className="text-teal-700 dark:text-teal-400 font-bold">
                    ₹
                    {treatmentPlans
                      .reduce((sum, p) => sum + Number(p.totalEstimate || 0), 0)
                      .toLocaleString('en-IN')}
                  </strong>
                </div>
              </div>

              <AnimatePresence initial={false}>
                {isPlansExpanded && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.16 }}
                    className="overflow-hidden"
                  >
                    <div className="grid grid-cols-1 @[560px]:grid-cols-2 @[940px]:grid-cols-3 gap-3">
                      {treatmentPlans.map(plan => {
                        const isBusy = planBusyId === plan._id;
                        return (
                          <div
                            key={plan._id}
                            className="p-4 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 space-y-2.5"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 text-xs">
                                  <span className="font-semibold text-slate-900 dark:text-white truncate">
                                    {plan.patientName}
                                  </span>
                                  <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                                    {plan.patientPhone}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                                  <span>{plan.doctorName}</span>
                                  <span
                                    className={`font-semibold ${
                                      plan.status === 'completed'
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : plan.status === 'in_progress'
                                        ? 'text-teal-600 dark:text-teal-400'
                                        : plan.status === 'approved'
                                        ? 'text-sky-600 dark:text-sky-400'
                                        : 'text-amber-600 dark:text-amber-400'
                                    }`}
                                  >
                                    {getPhaseLabel(plan.status)}
                                  </span>
                                </div>
                              </div>

                              <div className="text-right shrink-0">
                                <div className="text-sm font-bold tabular-nums text-teal-600 dark:text-teal-400">
                                  ₹{Number(plan.totalEstimate || 0).toLocaleString('en-IN')}
                                </div>
                                <div className="text-[11px] text-slate-400 tabular-nums">
                                  {(plan.items || []).length} procedures
                                </div>
                              </div>
                            </div>

                            <div className="space-y-1 text-[11px] text-slate-600 dark:text-zinc-300">
                              {(plan.items || []).slice(0, 3).map((item, idx) => (
                                <div key={item._id || idx} className="flex items-center justify-between gap-2">
                                  <span className="truncate">
                                    {item.description}
                                    {item.toothNumber ? ` (#${item.toothNumber})` : ''}
                                  </span>
                                  <span className="tabular-nums font-medium shrink-0">
                                    ₹
                                    {Math.max(
                                      0,
                                      Number(item.unitPrice || 0) - Number(item.discount || 0)
                                    ).toLocaleString('en-IN')}
                                  </span>
                                </div>
                              ))}
                              {(plan.items || []).length > 3 && (
                                <div className="text-slate-400">
                                  +{(plan.items || []).length - 3} more procedures
                                </div>
                              )}
                            </div>

                            <div className="flex items-center justify-between gap-2 pt-1">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleCheckoutPlanInPos(plan)}
                                className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-[11px] flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                              >
                                <CreditCard className="w-3 h-3" />
                                <span>Checkout in POS</span>
                              </button>

                              <DentalActionMenu
                                items={renderPlanMenu(plan)}
                                ariaLabel={`Actions for ${plan.patientName} treatment plan`}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </section>
          )}

          {/* Batch Selection Bar */}
          {selectedInvoiceIds.length > 0 && (
            <div className="p-3 bg-slate-100 dark:bg-[#24242B] text-slate-900 dark:text-white rounded-2xl border border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="text-teal-600 dark:text-teal-400 font-bold text-xs tabular-nums">
                  {selectedInvoiceIds.length} Selected
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 hidden @[560px]:inline tabular-nums">
                  {selectedInvoiceIds.length} of {filteredInvoices.length} shown
                </span>
                <button
                  type="button"
                  onClick={toggleSelectAll}
                  className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  {isAllSelected ? 'Deselect All' : `Select All (${filteredInvoices.length})`}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedInvoiceIds([])}
                  className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-white/10 hover:bg-slate-200 dark:hover:bg-white/5 text-xs text-slate-600 dark:text-slate-300 font-medium transition cursor-pointer"
                >
                  Clear Selection
                </button>
                <button
                  type="button"
                  onClick={() => setIsBatchDeleteOpen(true)}
                  className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Selected ({selectedInvoiceIds.length})</span>
                </button>
              </div>
            </div>
          )}

          {/* Desktop Invoices Table */}
          <div className="hidden @[560px]:block bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden">
            <div className="overflow-x-hidden">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-[#121216] text-[11px] font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-white/10">
                    <th className="py-3 pl-4 pr-1 w-9">
                      <input
                        type="checkbox"
                        checked={isAllSelected}
                        ref={el => {
                          if (el) el.indeterminate = isSomeSelected;
                        }}
                        onChange={toggleSelectAll}
                        className={DENTAL_CHECKBOX_CLASS}
                        title={isAllSelected ? 'Deselect all' : 'Select all'}
                      />
                    </th>
                    <th className="py-3 px-3 @[840px]:px-4 whitespace-nowrap">Invoice #</th>
                    <th className="py-3 px-3 @[840px]:px-4">Patient</th>
                    <th className="hidden @[840px]:table-cell py-3 px-3 @[840px]:px-4 whitespace-nowrap">Doctor</th>
                    <th className="hidden @[920px]:table-cell py-3 px-3 @[840px]:px-4">Procedure Details</th>
                    <th className="py-3 px-3 @[840px]:px-4 text-right whitespace-nowrap">Fee (₹)</th>
                    <th className="hidden @[960px]:table-cell py-3 px-3 @[840px]:px-4 text-right whitespace-nowrap">Paid (₹)</th>
                    <th className="hidden @[760px]:table-cell py-3 px-3 @[840px]:px-4 text-right whitespace-nowrap">Due (₹)</th>
                    <th className="py-3 px-3 @[840px]:px-4 whitespace-nowrap">Status</th>
                    <th className="py-3 px-3 @[840px]:px-4 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/10">
                  {filteredInvoices.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-10 text-center text-slate-400 dark:text-zinc-500">
                        No invoices match the current filter
                      </td>
                    </tr>
                  ) : (
                    filteredInvoices.map(inv => {
                      const isSelected = selectedInvoiceIds.includes(inv._id);
                      const isInspecting = inspectorInvoiceId === inv._id;
                      const instCount = inv.installments?.length || 0;
                      const paidInstCount = inv.installments?.filter(i => i.status === 'paid').length || 0;
                      return (
                        <tr
                          key={inv._id}
                          onClick={() => openInspector(inv, 'details')}
                          className={`transition cursor-pointer ${
                            isInspecting
                              ? 'bg-teal-50/70 dark:bg-teal-950/30'
                              : isSelected
                              ? 'bg-teal-50/40 dark:bg-teal-950/15'
                              : 'hover:bg-slate-50/60 dark:hover:bg-[#24242B]/50'
                          }`}
                        >
                          <td className="py-3 pl-4 pr-1 w-9" onClick={e => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelectInvoice(inv._id)}
                              className={DENTAL_CHECKBOX_CLASS}
                            />
                          </td>
                          <td className="py-3 px-3 @[840px]:px-4 whitespace-nowrap">
                            <div className="tabular-nums font-bold text-slate-900 dark:text-white">
                              {inv.invoiceNumber}
                            </div>
                            <div className="text-[11px] text-slate-400 tabular-nums">
                              {formatDisplayDate(inv.date)}
                            </div>
                          </td>
                          <td className="py-3 px-3 @[840px]:px-4 max-w-[180px]">
                            <div className="font-semibold text-slate-900 dark:text-white truncate">
                              {inv.patientName}
                            </div>
                            <div className="text-[11px] text-slate-400 tabular-nums truncate">
                              <span>{inv.patientPhone}</span>
                              <span className="@[840px]:hidden"> · {inv.doctorName}</span>
                            </div>
                          </td>
                          <td className="hidden @[840px]:table-cell py-3 px-3 @[840px]:px-4 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            {inv.doctorName}
                          </td>
                          <td className="hidden @[920px]:table-cell py-3 px-3 @[840px]:px-4 max-w-[200px]">
                            <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
                              {inv.lineItems?.[0]?.description || 'Consultation'}
                            </div>
                            {(inv.lineItems?.length || 0) > 1 && (
                              <div className="text-[11px] text-slate-400">
                                +{inv.lineItems.length - 1} more items
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 @[840px]:px-4 text-right tabular-nums whitespace-nowrap">
                            <div className="font-bold text-slate-900 dark:text-white">
                              ₹{inv.grandTotal.toLocaleString('en-IN')}
                            </div>
                            {inv.pendingDue > 0 && (
                              <div className="@[760px]:hidden text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                                Due ₹{inv.pendingDue.toLocaleString('en-IN')}
                              </div>
                            )}
                          </td>
                          <td className="hidden @[960px]:table-cell py-3 px-3 @[840px]:px-4 text-right tabular-nums text-emerald-600 dark:text-emerald-400 font-semibold whitespace-nowrap">
                            ₹{inv.paidAmount.toLocaleString('en-IN')}
                          </td>
                          <td className="hidden @[760px]:table-cell py-3 px-3 @[840px]:px-4 text-right tabular-nums font-bold text-rose-600 dark:text-rose-400 whitespace-nowrap">
                            ₹{inv.pendingDue.toLocaleString('en-IN')}
                          </td>
                          <td className="py-3 px-3 @[840px]:px-4 whitespace-nowrap">
                            <div className="space-y-0.5">
                              {renderStatusText(inv.status)}
                              {instCount > 0 && (
                                <div className="text-[11px] text-slate-400 tabular-nums">
                                  {paidInstCount}/{instCount} EMI
                                </div>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3 @[840px]:px-4 text-right whitespace-nowrap" onClick={e => e.stopPropagation()}>
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {inv.pendingDue > 0 ? (
                                <button
                                  type="button"
                                  onClick={() => openInspector(inv, 'collect')}
                                  className={DENTAL_ROW_CTA_CLASS}
                                >
                                  Collect
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => openInspector(inv, 'details')}
                                  className={DENTAL_ROW_CTA_CLASS}
                                >
                                  Receipt
                                </button>
                              )}

                              <DentalActionMenu
                                items={renderInvoiceMenu(inv)}
                                ariaLabel={`More actions for invoice ${inv.invoiceNumber}`}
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

          {/* Mobile Invoices Cards */}
          <div className="@[560px]:hidden space-y-2.5">
            {filteredInvoices.length === 0 ? (
              <div className="p-8 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 text-center text-xs text-slate-400 dark:text-zinc-500">
                No invoices match the current filter
              </div>
            ) : (
              filteredInvoices.map(inv => {
                const isSelected = selectedInvoiceIds.includes(inv._id);
                return (
                  <div
                    key={inv._id}
                    onClick={() => openInspector(inv, 'details')}
                    className={`p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border space-y-2.5 cursor-pointer ${
                      isSelected
                        ? 'border-slate-400 dark:border-white/30 bg-teal-50/40 dark:bg-teal-950/20'
                        : 'border-slate-200/80 dark:border-white/10'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onClick={e => e.stopPropagation()}
                          onChange={() => toggleSelectInvoice(inv._id)}
                          className={`mt-0.5 ${DENTAL_CHECKBOX_CLASS}`}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                              {inv.invoiceNumber}
                            </span>
                            {renderStatusText(inv.status)}
                          </div>
                          <div className="font-semibold text-xs text-slate-800 dark:text-zinc-200 truncate mt-0.5">
                            {inv.patientName}
                          </div>
                          <div className="text-[11px] text-slate-400 tabular-nums truncate">
                            {formatDisplayDate(inv.date)} · {inv.doctorName}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                          ₹{inv.grandTotal.toLocaleString('en-IN')}
                        </div>
                        {inv.pendingDue > 0 && (
                          <div className="text-[11px] font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                            Due ₹{inv.pendingDue.toLocaleString('en-IN')}
                          </div>
                        )}
                      </div>
                    </div>

                    <div
                      className="flex items-center justify-between gap-2 pt-1"
                      onClick={e => e.stopPropagation()}
                    >
                      <span className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                        {inv.lineItems?.[0]?.description || 'Consultation'}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {inv.pendingDue > 0 ? (
                          <button
                            type="button"
                            onClick={() => openInspector(inv, 'collect')}
                            className={DENTAL_ROW_CTA_CLASS}
                          >
                            Collect
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openInspector(inv, 'details')}
                            className={DENTAL_ROW_CTA_CLASS}
                          >
                            Receipt
                          </button>
                        )}
                        <DentalActionMenu
                          items={renderInvoiceMenu(inv)}
                          ariaLabel={`More actions for invoice ${inv.invoiceNumber}`}
                        />
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
          </div>
        </div>

        {/* Right Split Inspector */}
        <DentalSplitInspector
          isOpen={Boolean(inspectorInvoice)}
          onClose={closeInspector}
          title={
            inspectorInvoice
              ? inspectorMode === 'collect'
                ? `Collect ${inspectorInvoice.invoiceNumber}`
                : inspectorMode === 'installments'
                ? `EMI Schedule ${inspectorInvoice.invoiceNumber}`
                : `Invoice ${inspectorInvoice.invoiceNumber}`
              : 'Invoice'
          }
          subtitle={
            inspectorInvoice
              ? `${inspectorInvoice.patientName} · ${formatDisplayDate(inspectorInvoice.date)}`
              : undefined
          }
          panelKey={`${inspectorInvoice?._id || 'none'}-${inspectorMode}`}
          footer={
            inspectorInvoice && inspectorMode === 'details' ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={printDentalDocument}
                    className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print A4 Receipt</span>
                  </button>
                  <button
                    type="button"
                    disabled={isDispatchingWhatsApp}
                    onClick={() => handleSendWhatsAppPdf(inspectorInvoice)}
                    className="px-3 py-1.5 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{isDispatchingWhatsApp ? 'Sending...' : 'WhatsApp PDF'}</span>
                  </button>
                </div>

                {onOpenWhatsApp && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenWhatsApp({
                        name: inspectorInvoice.patientName,
                        phone: inspectorInvoice.patientPhone
                      })
                    }
                    className="p-2 rounded-xl border border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                    title="Open WhatsApp Chat"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ) : undefined
          }
        >
          {inspectorInvoice && (
            <div className="space-y-4 text-xs">
              {/* Mode Switcher */}
              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#24242B] max-w-full overflow-x-auto scrollbar-none">
                <button
                  type="button"
                  onClick={() => setInspectorMode('details')}
                  className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                    inspectorMode === 'details'
                      ? 'bg-white dark:bg-[#121216] text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-500 dark:text-zinc-400'
                  }`}
                >
                  A4 Receipt
                </button>
                {inspectorInvoice.pendingDue > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setCollectAmount(inspectorInvoice.pendingDue);
                      setInspectorMode('collect');
                    }}
                    className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                      inspectorMode === 'collect'
                        ? 'bg-white dark:bg-[#121216] text-teal-700 dark:text-teal-300 shadow-2xs'
                        : 'text-slate-500 dark:text-zinc-400'
                    }`}
                  >
                    Collect (₹{inspectorInvoice.pendingDue.toLocaleString('en-IN')})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    initInstallmentDrafts(inspectorInvoice);
                    setInspectorMode('installments');
                  }}
                  className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                    inspectorMode === 'installments'
                      ? 'bg-white dark:bg-[#121216] text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-500 dark:text-zinc-400'
                  }`}
                >
                  EMI Schedule
                </button>
              </div>

              {/* MODE 1: DETAILS / A4 RECEIPT PREVIEW */}
              {inspectorMode === 'details' && (
                <div className="space-y-3.5">
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#121216] space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white">
                          {clinicDisplayName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                          {inspectorInvoice.doctorName}
                        </div>
                      </div>
                      {renderStatusText(inspectorInvoice.status)}
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200/70 dark:border-white/10 text-[11px]">
                      <div>
                        <span className="text-slate-400 block">Patient</span>
                        <span className="font-semibold text-slate-800 dark:text-zinc-200">
                          {inspectorInvoice.patientName}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Phone</span>
                        <span className="font-semibold text-slate-800 dark:text-zinc-200 tabular-nums">
                          {inspectorInvoice.patientPhone}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                      Itemized Procedures
                    </div>
                    <div className="divide-y divide-slate-100 dark:divide-white/[0.06] rounded-xl border border-slate-200/80 dark:border-white/10 overflow-hidden">
                      {(inspectorInvoice.lineItems || []).map((li, idx) => (
                        <div key={idx} className="p-2.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-medium text-slate-900 dark:text-white truncate">
                              {li.description || li.procedureCode}
                            </div>
                            <div className="text-[11px] text-slate-400 tabular-nums">
                              {li.toothNumbers && li.toothNumbers.length > 0
                                ? `Teeth #${li.toothNumbers.join(', #')}`
                                : 'General'}
                              {li.quantity && li.quantity > 1 ? ` · Qty ${li.quantity}` : ''}
                            </div>
                          </div>
                          <span className="tabular-nums font-semibold text-slate-900 dark:text-white shrink-0">
                            ₹{Number(li.netAmount || 0).toLocaleString('en-IN')}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#121216] space-y-1.5 tabular-nums">
                    <div className="flex justify-between text-slate-500 dark:text-zinc-400">
                      <span>Grand Total</span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        ₹{inspectorInvoice.grandTotal.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                      <span>Amount Paid</span>
                      <span className="font-semibold">
                        ₹{inspectorInvoice.paidAmount.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex justify-between text-rose-600 dark:text-rose-400 pt-1 border-t border-slate-200/70 dark:border-white/10 font-bold">
                      <span>Pending Due</span>
                      <span>₹{inspectorInvoice.pendingDue.toLocaleString('en-IN')}</span>
                    </div>
                  </div>

                  {(inspectorInvoice.payments || []).length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                        Payment Records
                      </div>
                      <div className="space-y-1">
                        {inspectorInvoice.payments.map((p, idx) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between text-[11px] text-slate-600 dark:text-zinc-300"
                          >
                            <span>
                              {String(p.mode).toUpperCase()}
                              {p.transactionRef ? ` · ${p.transactionRef}` : ''}
                            </span>
                            <span className="tabular-nums font-semibold">
                              ₹{Number(p.amount || 0).toLocaleString('en-IN')}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {inspectorInvoice.notes && (
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#121216] text-[11px] text-slate-600 dark:text-zinc-300">
                      <div className="font-semibold text-slate-800 dark:text-zinc-200 mb-0.5">
                        Notes and Post-Op Care
                      </div>
                      <p className="whitespace-pre-line">{inspectorInvoice.notes}</p>
                    </div>
                  )}
                </div>
              )}

              {/* MODE 2: COLLECT PAYMENT + DYNAMIC UPI QR */}
              {inspectorMode === 'collect' && (
                <form onSubmit={handleRecordPayment} className="space-y-3.5">
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      Amount to Collect (₹)
                    </label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={inspectorInvoice.pendingDue}
                      value={collectAmount || ''}
                      onChange={e => setCollectAmount(Math.max(0, Number(e.target.value) || 0))}
                      className={`${inputClass} tabular-nums text-base font-bold text-teal-600 dark:text-teal-400`}
                    />
                    <span className="text-[11px] text-slate-400 tabular-nums mt-1 block">
                      Total Pending: ₹{inspectorInvoice.pendingDue.toLocaleString('en-IN')}
                    </span>
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      Payment Mode
                    </label>
                    <DentalSelect
                      value={collectMode}
                      onChange={val =>
                        setCollectMode(val as 'upi' | 'cash' | 'card' | 'insurance')
                      }
                      ariaLabel="Payment mode"
                      searchable={false}
                      className="w-full"
                      options={[
                        { value: 'upi', label: 'NPCI Dynamic UPI' },
                        { value: 'cash', label: 'Cash at Reception' },
                        { value: 'card', label: 'Card POS Terminal' },
                        { value: 'insurance', label: 'TPA / Corporate Insurance' }
                      ]}
                    />
                  </div>

                  {collectMode === 'upi' && (
                    <div className="p-3 rounded-2xl bg-slate-50 dark:bg-[#121216] space-y-2.5">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-slate-500 dark:text-zinc-400 shrink-0">
                          UPI VPA
                        </span>
                        <input
                          type="text"
                          value={branchVpa}
                          onChange={e => setCustomUpiVpa(e.target.value)}
                          placeholder="clinic@upi"
                          className="flex-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-xs text-slate-900 dark:text-white outline-none"
                        />
                      </div>

                      {collectQrMatrix.length > 0 ? (
                        <div className="flex items-center gap-3">
                          <div className="w-28 h-28 bg-white p-1.5 rounded-xl border border-slate-200 shrink-0 flex items-center justify-center">
                            <svg
                              viewBox={`0 0 ${collectQrMatrix.length} ${collectQrMatrix.length}`}
                              className="w-full h-full"
                            >
                              {collectQrMatrix.map((row, r) =>
                                row.map((isDark, c) =>
                                  isDark ? (
                                    <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#111827" />
                                  ) : null
                                )
                              )}
                            </svg>
                          </div>
                          <div className="text-[11px] space-y-1 min-w-0">
                            <div className="font-semibold text-slate-800 dark:text-zinc-200 flex items-center gap-1">
                              <QrCode className="w-3.5 h-3.5 text-teal-600" />
                              <span>Scan UPI QR</span>
                            </div>
                            <div className="text-slate-500 dark:text-zinc-400 truncate">{branchVpa}</div>
                            <div className="tabular-nums font-bold text-teal-600 dark:text-teal-400 text-sm">
                              ₹{collectAmount.toLocaleString('en-IN')}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-400">
                          Enter clinic UPI VPA above to render scan-and-pay QR
                        </p>
                      )}
                    </div>
                  )}

                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      Reference / UTR Number
                    </label>
                    <input
                      type="text"
                      value={collectRef}
                      onChange={e => setCollectRef(e.target.value)}
                      placeholder="Enter transaction reference (optional)"
                      className={`${inputClass} tabular-nums`}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => onOpenPosWithPrefill({ existingInvoiceId: inspectorInvoice._id })}
                      className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-[#24242B] cursor-pointer"
                    >
                      Open in POS
                    </button>
                    <button
                      type="submit"
                      disabled={isRecordingPayment || collectAmount <= 0}
                      className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs cursor-pointer disabled:opacity-50"
                    >
                      {isRecordingPayment ? 'Recording...' : 'Record Payment'}
                    </button>
                  </div>
                </form>
              )}

              {/* MODE 3: EMI MILESTONES BUILDER */}
              {inspectorMode === 'installments' && (
                <form onSubmit={handleSaveInstallments} className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-700 dark:text-zinc-200">
                      Quick Split
                    </span>
                    <div className="flex items-center gap-1.5">
                      {[2, 3, 4].map(n => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => handlePresetInstallments(n)}
                          className="px-2.5 py-1 rounded-lg border border-slate-200/90 dark:border-white/12 bg-slate-50 dark:bg-[#24242B] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 hover:border-slate-300 dark:hover:border-white/25 cursor-pointer"
                        >
                          {n}x
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          const due = new Date();
                          due.setMonth(due.getMonth() + installmentDrafts.length);
                          setInstallmentDrafts(prev => [
                            ...prev,
                            {
                              title: `Milestone ${prev.length + 1}`,
                              amount: 0,
                              dueDate: due.toISOString().split('T')[0],
                              status: 'pending'
                            }
                          ]);
                        }}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-teal-600 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/30 flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add Row</span>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
                    {installmentDrafts.map((inst, idx) => {
                      const isPersisted = Boolean(inspectorInvoice.installments?.[idx]);
                      return (
                        <div
                          key={idx}
                          className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 space-y-2"
                        >
                          <div className="grid grid-cols-12 gap-1.5 items-center">
                            <input
                              type="text"
                              required
                              value={inst.title}
                              onChange={e =>
                                setInstallmentDrafts(prev =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, title: e.target.value } : row
                                  )
                                )
                              }
                              placeholder="Milestone title"
                              className="col-span-12 sm:col-span-5 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-slate-900 dark:text-white text-[11px]"
                            />
                            <input
                              type="number"
                              min={1}
                              required
                              value={inst.amount}
                              onChange={e =>
                                setInstallmentDrafts(prev =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, amount: Number(e.target.value || 0) } : row
                                  )
                                )
                              }
                              className="col-span-5 sm:col-span-3 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-slate-900 dark:text-white text-[11px] text-right tabular-nums"
                            />
                            <input
                              type="date"
                              required
                              value={formatIsoDate(inst.dueDate)}
                              onChange={e =>
                                setInstallmentDrafts(prev =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, dueDate: e.target.value } : row
                                  )
                                )
                              }
                              className="col-span-6 sm:col-span-3 px-1.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] text-slate-900 dark:text-white text-[11px] tabular-nums"
                            />
                            <div className="col-span-1 flex justify-end">
                              {installmentDrafts.length > 1 && inst.status !== 'paid' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setInstallmentDrafts(prev => prev.filter((_, i) => i !== idx))
                                  }
                                  className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                                  title="Remove row"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center justify-between text-[11px]">
                            <span
                              className={`font-semibold ${
                                inst.status === 'paid'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              {inst.status === 'paid' ? 'Paid' : 'Pending'}
                            </span>

                            {inst.status !== 'paid' && isPersisted && (
                              <button
                                type="button"
                                disabled={invoiceBusyId === inspectorInvoice._id}
                                onClick={() => handleGeneratePaymentLink(inspectorInvoice, idx)}
                                className="px-2.5 py-1 rounded-lg border border-teal-500/30 bg-teal-500/10 hover:bg-teal-500/20 text-teal-700 dark:text-teal-300 font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <Link2 className="w-3 h-3" />
                                <span>Send Link</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                    <span>
                      Schedule Sum: <strong className="text-slate-900 dark:text-white">₹{milestoneSum.toLocaleString('en-IN')}</strong>
                    </span>
                    <span>
                      Invoice Total: ₹{inspectorInvoice.grandTotal.toLocaleString('en-IN')}
                    </span>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="submit"
                      disabled={isSavingInstallments}
                      className="w-full py-2 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs cursor-pointer disabled:opacity-50"
                    >
                      {isSavingInstallments ? 'Saving Schedule...' : 'Save Schedule'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </DentalSplitInspector>
      </div>

      {/* Batch Delete Confirmation Modal */}
      <AnimatePresence>
        {isBatchDeleteOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/25 backdrop-blur-xs"
            onClick={() => !isBatchDeleting && setIsBatchDeleteOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={SHEET_SPRING}
              onClick={e => e.stopPropagation()}
              className="bg-white/95 dark:bg-[#1C1C22]/95 backdrop-blur-2xl rounded-2xl max-w-md w-full border border-slate-200 dark:border-white/10 shadow-2xl p-6 space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-base">
                    Delete {selectedInvoiceIds.length} Selected Invoices
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Permanently remove these invoices and ledger entries
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={isBatchDeleting}
                  onClick={() => setIsBatchDeleteOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 text-slate-600 dark:text-slate-300 font-semibold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isBatchDeleting}
                  onClick={handleBatchDeleteInvoices}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  {isBatchDeleting ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isBatchDeleting ? 'Deleting...' : `Confirm Delete (${selectedInvoiceIds.length})`}
                  </span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {renderPrintableSheet()}
    </MotionConfig>
  );
};

export default BillingInvoicesView;
