'use client';

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import {
  Truck,
  Search,
  Plus,
  RefreshCw,
  Trash2,
  Edit2,
  Wallet,
  Download,
  Upload,
  CheckCircle2,
  AlertCircle,
  X,
  Star,
  PackageCheck
} from 'lucide-react';
import { DentalLabOrder, DentalVendor, DentalPatientEMR } from '@/types/dental';
import { apiClient } from '@/lib/api';
import {
  SHEET_SPRING,
  DENTAL_INPUT_CLASS,
  DENTAL_CHECKBOX_CLASS,
  DENTAL_ROW_CTA_CLASS,
  downloadCsvFile,
  useEscapeKey
} from '@/components/dental/shared/DentalMotionAndUI';
import { DentalSplitInspector } from '@/components/dental/shared/DentalInspectorContext';
import { DentalActionMenu, DentalActionMenuItem } from '@/components/dental/shared/DentalActionPopover';
import { DentalSelect } from '@/components/dental/shared/DentalSelect';
import { BulkCsvImporterModal } from '@/components/dental/migration/BulkCsvImporterModal';

export interface DentalLabOrderPrefill {
  customerId?: string;
  patientName: string;
  patientPhone?: string;
  doctorName?: string;
  itemType?: string;
  toothNumbers?: number[];
}

export interface DentalLabTrackerViewProps {
  branchId?: string;
  labOrders: DentalLabOrder[];
  vendors: DentalVendor[];
  patients: DentalPatientEMR[];
  loading?: boolean;
  prefillOrder?: DentalLabOrderPrefill | null;
  onClearPrefill?: () => void;
  onRefresh: () => void;
  onShowNotice?: (type: 'success' | 'error', text: string, url?: string) => void;
}

type LabSectionTab = 'orders' | 'vendors';
type LabStatusFilter =
  | 'all'
  | 'sent_to_lab'
  | 'in_fabrication'
  | 'received_at_clinic'
  | 'cemented_fitted';
type LabInspectorMode = 'new_order' | 'edit_order' | 'vendor_form' | 'settle_payable' | null;

function getOrderId(order: DentalLabOrder): string {
  return order.id || order._id || '';
}

function getVendorId(vendor: DentalVendor): string {
  return vendor._id || vendor.id || '';
}

function formatIsoDate(value?: string | Date): string {
  if (!value) return '';
  if (typeof value === 'string') return value.split('T')[0];
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().split('T')[0];
}

function formatVendorCategory(cat: DentalVendor['category']): string {
  switch (cat) {
    case 'dental_lab':
      return 'Dental Lab';
    case 'dental_materials':
      return 'Dental Materials';
    case 'pharma':
      return 'Pharma';
    case 'equipment':
      return 'Equipment';
    default:
      return 'Vendor';
  }
}

function getStatusLabel(status: DentalLabOrder['status']): string {
  switch (status) {
    case 'sent_to_lab':
      return 'Sent';
    case 'in_fabrication':
      return 'Fabricating';
    case 'received_at_clinic':
      return 'Ready';
    case 'cemented_fitted':
      return 'Fitted';
    default:
      return status;
  }
}

export const DentalLabTrackerView: React.FC<DentalLabTrackerViewProps> = ({
  branchId,
  labOrders,
  vendors,
  patients,
  loading = false,
  prefillOrder = null,
  onClearPrefill,
  onRefresh,
  onShowNotice
}) => {
  const activeBranchId = branchId && branchId !== 'all' ? branchId : 'branch_calicut';

  const [localNotice, setLocalNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const notify = useCallback(
    (type: 'success' | 'error', text: string) => {
      if (onShowNotice) {
        onShowNotice(type, text);
      } else {
        setLocalNotice({ type, text });
        setTimeout(() => {
          setLocalNotice(prev => (prev?.text === text ? null : prev));
        }, 4200);
      }
    },
    [onShowNotice]
  );

  // Section & Filters
  const [activeSection, setActiveSection] = useState<LabSectionTab>('orders');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<LabStatusFilter>('all');

  // Importer Modal & Batch Delete Confirmation Modal
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [isBatchDeleteOpen, setIsBatchDeleteOpen] = useState(false);
  const [isBatchDeleting, setIsBatchDeleting] = useState(false);

  // Split Inspector State
  const [inspectorMode, setInspectorMode] = useState<LabInspectorMode>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // New Lab Order Form State
  const [newOrderForm, setNewOrderForm] = useState(() => ({
    customerId: '',
    patientName: '',
    patientPhone: '',
    toothNumbers: '36',
    itemType: 'Zirconia Crown',
    shade: 'A2',
    labName: '',
    cost: 0,
    expectedDate: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    notes: ''
  }));

  // Edit Lab Order State
  const [editingOrder, setEditingOrder] = useState<DentalLabOrder | null>(null);
  const [editingTeethInput, setEditingTeethInput] = useState('');

  // Vendor Form State
  const [editingVendor, setEditingVendor] = useState<DentalVendor | null>(null);
  const [vendorForm, setVendorForm] = useState({
    name: '',
    category: 'dental_lab' as DentalVendor['category'],
    contactPerson: '',
    phone: '',
    city: '',
    turnaroundDays: 3,
    outstandingPayables: 0,
    specialties: ''
  });

  // Settle Vendor Payable State
  const [payingVendor, setPayingVendor] = useState<DentalVendor | null>(null);
  const [payForm, setPayForm] = useState({
    amount: 0,
    mode: 'bank_transfer' as 'bank_transfer' | 'upi' | 'card' | 'cash',
    reference: '',
    notes: '',
    logExpense: true
  });

  useEscapeKey(() => {
    if (!isBatchDeleting) setIsBatchDeleteOpen(false);
  }, isBatchDeleteOpen);

  // Consume prefillOrder safely
  useEffect(() => {
    if (!prefillOrder) return;
    const id = window.requestAnimationFrame(() => {
      setActiveSection('orders');
      setNewOrderForm({
        customerId: prefillOrder.customerId || '',
        patientName: prefillOrder.patientName || '',
        patientPhone: prefillOrder.patientPhone || '',
        toothNumbers:
          prefillOrder.toothNumbers && prefillOrder.toothNumbers.length > 0
            ? prefillOrder.toothNumbers.join(', ')
            : '36',
        itemType: prefillOrder.itemType || 'Zirconia Crown',
        shade: 'A2',
        labName: vendors[0]?.name || 'Dental Lab Partner',
        cost: 0,
        expectedDate: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        notes: prefillOrder.itemType ? `Ordered from POS: ${prefillOrder.itemType}` : ''
      });
      setInspectorMode('new_order');
      onClearPrefill?.();
    });
    return () => window.cancelAnimationFrame(id);
  }, [prefillOrder, vendors, onClearPrefill]);

  // Filtered Orders & Vendors
  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return labOrders.filter(order => {
      if (statusFilter !== 'all' && order.status !== statusFilter) return false;
      if (!q) return true;
      const orderId = getOrderId(order).toLowerCase();
      return (
        orderId.includes(q) ||
        (order.patientName || '').toLowerCase().includes(q) ||
        (order.itemType || '').toLowerCase().includes(q) ||
        (order.shade || '').toLowerCase().includes(q) ||
        (order.labName || '').toLowerCase().includes(q)
      );
    });
  }, [labOrders, statusFilter, searchQuery]);

  const filteredVendors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return vendors;
    return vendors.filter(
      v =>
        (v.name || '').toLowerCase().includes(q) ||
        (v.city || '').toLowerCase().includes(q) ||
        (v.contactPerson || '').toLowerCase().includes(q) ||
        (v.specialties || []).join(' ').toLowerCase().includes(q)
    );
  }, [vendors, searchQuery]);

  // Multi-select helpers
  const visibleOrderIds = useMemo(
    () => filteredOrders.map(getOrderId).filter(Boolean),
    [filteredOrders]
  );
  const isAllOrdersSelected =
    visibleOrderIds.length > 0 && visibleOrderIds.every(id => selectedOrderIds.includes(id));
  const isSomeOrdersSelected = selectedOrderIds.length > 0 && !isAllOrdersSelected;

  const toggleSelectOrder = (id: string) => {
    setSelectedOrderIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const toggleSelectAllOrders = () => {
    if (isAllOrdersSelected) {
      setSelectedOrderIds(prev => prev.filter(id => !visibleOrderIds.includes(id)));
    } else {
      setSelectedOrderIds(prev => Array.from(new Set([...prev, ...visibleOrderIds])));
    }
  };

  // Open Inspector Helpers
  const handleOpenNewOrder = () => {
    setActiveSection('orders');
    setNewOrderForm({
      customerId: '',
      patientName: '',
      patientPhone: '',
      toothNumbers: '36',
      itemType: 'Zirconia Crown',
      shade: 'A2',
      labName: vendors[0]?.name || 'Dental Lab Partner',
      cost: 0,
      expectedDate: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      notes: ''
    });
    setInspectorMode('new_order');
  };

  const handleOpenEditOrder = (order: DentalLabOrder) => {
    setEditingOrder({ ...order });
    setEditingTeethInput((order.toothNumbers || []).join(', '));
    setInspectorMode('edit_order');
  };

  const handleOpenAddVendor = () => {
    setEditingVendor(null);
    setVendorForm({
      name: '',
      category: 'dental_lab',
      contactPerson: '',
      phone: '',
      city: '',
      turnaroundDays: 3,
      outstandingPayables: 0,
      specialties: ''
    });
    setInspectorMode('vendor_form');
  };

  const handleOpenEditVendor = (ven: DentalVendor) => {
    setEditingVendor(ven);
    setVendorForm({
      name: ven.name || '',
      category: ven.category || 'dental_lab',
      contactPerson: ven.contactPerson || '',
      phone: ven.phone || '',
      city: ven.city || '',
      turnaroundDays: ven.turnaroundDays ?? 3,
      outstandingPayables: Number(ven.outstandingPayables || 0),
      specialties: Array.isArray(ven.specialties) ? ven.specialties.join(', ') : ''
    });
    setInspectorMode('vendor_form');
  };

  const handleOpenSettlePayable = (ven: DentalVendor) => {
    setPayingVendor(ven);
    setPayForm({
      amount: Number(ven.outstandingPayables || 0),
      mode: 'bank_transfer',
      reference: '',
      notes: '',
      logExpense: true
    });
    setInspectorMode('settle_payable');
  };

  const closeInspector = () => {
    setInspectorMode(null);
    setEditingOrder(null);
    setEditingVendor(null);
    setPayingVendor(null);
  };

  // Lab Order Mutations
  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosenPatient = patients.find(p => p.customerId === newOrderForm.customerId);
    const resolvedName = newOrderForm.patientName.trim() || chosenPatient?.name || '';
    const resolvedPhone = newOrderForm.patientPhone.trim() || chosenPatient?.phone || '';
    if (!resolvedName) {
      notify('error', 'Select a patient or enter a patient name');
      return;
    }

    const toothNums = newOrderForm.toothNumbers
      .split(',')
      .map(s => parseInt(s.trim(), 10))
      .filter(n => !Number.isNaN(n) && n >= 11 && n <= 85);

    setIsSubmitting(true);
    try {
      await apiClient('/api/dental/lab-orders', {
        method: 'POST',
        body: JSON.stringify({
          branchId: activeBranchId,
          customerId: newOrderForm.customerId || chosenPatient?.customerId || undefined,
          patientName: resolvedName,
          patientPhone: resolvedPhone || undefined,
          toothNumbers: toothNums.length > 0 ? toothNums : [36],
          itemType: newOrderForm.itemType,
          shade: newOrderForm.shade,
          labName: newOrderForm.labName.trim() || vendors[0]?.name || 'Dental Lab Partner',
          cost: Number(newOrderForm.cost || 0),
          expectedDate: newOrderForm.expectedDate,
          notes: newOrderForm.notes.trim() || undefined
        })
      });
      closeInspector();
      notify('success', `Created lab order for ${resolvedName}`);
      onRefresh();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Could not create lab order');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveOrderEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrder) return;
    const orderId = getOrderId(editingOrder);
    if (!orderId) return;

    const parsedTeeth = editingTeethInput
      .split(',')
      .map(s => parseInt(s.trim(), 10))
      .filter(n => !Number.isNaN(n) && n >= 11 && n <= 85);

    setIsSubmitting(true);
    try {
      await apiClient(`/api/dental/lab-orders/${orderId}`, {
        method: 'PUT',
        body: JSON.stringify({
          toothNumbers: parsedTeeth.length > 0 ? parsedTeeth : editingOrder.toothNumbers,
          itemType: editingOrder.itemType,
          shade: editingOrder.shade,
          labName: editingOrder.labName,
          cost: Number(editingOrder.cost || 0),
          expectedDate: formatIsoDate(editingOrder.expectedDate),
          status: editingOrder.status,
          notes: editingOrder.notes
        })
      });
      closeInspector();
      notify('success', `Updated lab order for ${editingOrder.patientName}`);
      onRefresh();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Could not update lab order');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateOrderStatus = async (orderId: string, nextStatus: DentalLabOrder['status']) => {
    if (!orderId) return;
    try {
      await apiClient(`/api/dental/lab-orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus })
      });
      notify('success', `Lab order updated to ${getStatusLabel(nextStatus)}`);
      onRefresh();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Could not update lab order status');
    }
  };

  const handleDeleteOrder = async (order: DentalLabOrder) => {
    const orderId = getOrderId(order);
    if (!orderId) return;
    try {
      await apiClient(`/api/dental/lab-orders/${orderId}`, { method: 'DELETE' });
      setSelectedOrderIds(prev => prev.filter(id => id !== orderId));
      if (editingOrder && getOrderId(editingOrder) === orderId) closeInspector();
      notify('success', `Deleted lab order for ${order.patientName}`);
      onRefresh();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Could not delete lab order');
    }
  };

  const handleBatchDeleteOrders = async () => {
    if (selectedOrderIds.length === 0) return;
    setIsBatchDeleting(true);
    try {
      await apiClient('/api/dental/lab-orders/batch-delete', {
        method: 'POST',
        body: JSON.stringify({ ids: selectedOrderIds })
      });
      const count = selectedOrderIds.length;
      setSelectedOrderIds([]);
      setIsBatchDeleteOpen(false);
      notify('success', `Deleted ${count} selected lab orders`);
      onRefresh();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Could not delete selected lab orders');
    } finally {
      setIsBatchDeleting(false);
    }
  };

  // Vendor Mutations
  const handleSaveVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendorForm.name.trim()) {
      notify('error', 'Enter a lab partner name');
      return;
    }
    setIsSubmitting(true);
    try {
      const payload = {
        name: vendorForm.name.trim(),
        category: vendorForm.category,
        contactPerson: vendorForm.contactPerson.trim(),
        phone: vendorForm.phone.trim(),
        city: vendorForm.city.trim(),
        turnaroundDays: Number(vendorForm.turnaroundDays || 0),
        outstandingPayables: Number(vendorForm.outstandingPayables || 0),
        specialties: vendorForm.specialties
          .split(',')
          .map(s => s.trim())
          .filter(Boolean)
      };

      const venId = editingVendor ? getVendorId(editingVendor) : '';
      if (venId) {
        await apiClient(`/api/dental/vendors/${venId}`, {
          method: 'PUT',
          body: JSON.stringify(payload)
        });
        notify('success', `Updated partner ${payload.name}`);
      } else {
        await apiClient('/api/dental/vendors', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        notify('success', `Added partner ${payload.name}`);
      }
      closeInspector();
      onRefresh();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Could not save lab partner');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteVendor = async (ven: DentalVendor) => {
    const venId = getVendorId(ven);
    if (!venId) return;
    try {
      await apiClient(`/api/dental/vendors/${venId}`, { method: 'DELETE' });
      if (editingVendor && getVendorId(editingVendor) === venId) closeInspector();
      notify('success', `Removed partner ${ven.name}`);
      onRefresh();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Could not delete lab partner');
    }
  };

  const handleSettlePayable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingVendor || payForm.amount <= 0) {
      notify('error', 'Enter a settlement amount greater than zero');
      return;
    }
    const venId = getVendorId(payingVendor);
    if (!venId) return;
    setIsSubmitting(true);
    try {
      await apiClient(`/api/dental/vendors/${venId}/pay`, {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(payForm.amount),
          mode: payForm.mode,
          reference: payForm.reference.trim(),
          notes: payForm.notes.trim(),
          logExpense: payForm.logExpense,
          branchId: activeBranchId
        })
      });
      closeInspector();
      notify(
        'success',
        `Recorded payment of ₹${Number(payForm.amount).toLocaleString('en-IN')} to ${payingVendor.name}`
      );
      onRefresh();
    } catch (err: unknown) {
      notify('error', err instanceof Error ? err.message : 'Could not settle payable');
    } finally {
      setIsSubmitting(false);
    }
  };

  // CSV Export
  const handleExportCsv = () => {
    const today = new Date().toISOString().split('T')[0];
    if (activeSection === 'vendors') {
      downloadCsvFile(
        `dental_lab_partners_${today}.csv`,
        [
          'Partner Name',
          'Category',
          'Contact Person',
          'Phone',
          'City',
          'Turnaround Days',
          'Outstanding Payables',
          'Rating',
          'Specialties'
        ],
        filteredVendors.map(v => [
          v.name,
          formatVendorCategory(v.category),
          v.contactPerson,
          v.phone,
          v.city,
          v.turnaroundDays ?? '',
          v.outstandingPayables,
          v.rating,
          (v.specialties || []).join('; ')
        ])
      );
      notify('success', `Exported ${filteredVendors.length} lab partners to CSV`);
    } else {
      downloadCsvFile(
        `dental_lab_orders_${today}.csv`,
        [
          'Order ID',
          'Patient Name',
          'FDI Teeth',
          'Prosthetic Type',
          'Shade',
          'Lab Partner',
          'Lab Cost',
          'Sent Date',
          'Expected Date',
          'Status',
          'Notes'
        ],
        filteredOrders.map(o => [
          getOrderId(o),
          o.patientName,
          (o.toothNumbers || []).join(', '),
          o.itemType,
          o.shade,
          o.labName,
          o.cost,
          formatIsoDate(o.sentDate),
          formatIsoDate(o.expectedDate),
          getStatusLabel(o.status),
          o.notes || ''
        ])
      );
      notify('success', `Exported ${filteredOrders.length} lab orders to CSV`);
    }
  };

  const renderOrderStageCta = (order: DentalLabOrder) => {
    const orderId = getOrderId(order);
    if (order.status === 'sent_to_lab') {
      return (
        <button
          type="button"
          onClick={() => handleUpdateOrderStatus(orderId, 'in_fabrication')}
          className={DENTAL_ROW_CTA_CLASS}
        >
          Start Fab
        </button>
      );
    }
    if (order.status === 'in_fabrication') {
      return (
        <button
          type="button"
          onClick={() => handleUpdateOrderStatus(orderId, 'received_at_clinic')}
          className={DENTAL_ROW_CTA_CLASS}
        >
          <PackageCheck className="w-3 h-3 shrink-0" />
          <span>Mark Received</span>
        </button>
      );
    }
    if (order.status === 'received_at_clinic') {
      return (
        <button
          type="button"
          onClick={() => handleUpdateOrderStatus(orderId, 'cemented_fitted')}
          className={DENTAL_ROW_CTA_CLASS}
        >
          Mark Fitted
        </button>
      );
    }
    return (
      <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1 whitespace-nowrap shrink-0">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>Fitted</span>
      </span>
    );
  };

  const renderOrderMenu = (order: DentalLabOrder): DentalActionMenuItem[] => [
    {
      id: 'edit-order',
      label: 'Edit Order',
      icon: <Edit2 className="w-3.5 h-3.5" />,
      onClick: () => handleOpenEditOrder(order)
    },
    {
      id: 'delete-order',
      label: 'Delete Order',
      icon: <Trash2 className="w-3.5 h-3.5" />,
      variant: 'danger',
      requireConfirm: true,
      confirmLabel: 'Confirm Delete',
      onClick: () => handleDeleteOrder(order)
    }
  ];

  const renderVendorMenu = (ven: DentalVendor): DentalActionMenuItem[] => [
    {
      id: 'edit-vendor',
      label: 'Edit Partner',
      icon: <Edit2 className="w-3.5 h-3.5" />,
      onClick: () => handleOpenEditVendor(ven)
    },
    {
      id: 'settle-payable',
      label: 'Settle Payable',
      icon: <Wallet className="w-3.5 h-3.5" />,
      onClick: () => handleOpenSettlePayable(ven)
    },
    {
      id: 'delete-vendor',
      label: 'Delete Partner',
      icon: <Trash2 className="w-3.5 h-3.5" />,
      variant: 'danger',
      requireConfirm: true,
      confirmLabel: 'Confirm Delete',
      onClick: () => handleDeleteVendor(ven)
    }
  ];

  const totalVendorPayables = useMemo(
    () => vendors.reduce((sum, v) => sum + Number(v.outstandingPayables || 0), 0),
    [vendors]
  );

  const inputClass = DENTAL_INPUT_CLASS;

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex items-start">
        <div className="flex-1 min-w-0">
          <div className="@container w-full min-w-0 space-y-4">
          {/* Local fallback notice */}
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

          {/* Header */}
          <div className="flex flex-col @[840px]:flex-row @[840px]:items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Truck className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                <span className="truncate">Dental Lab Orders and Prosthetics Logistics</span>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                  ({labOrders.length})
                </span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Zirconia crowns, PFM, aligners, Vita shade verification, and lab vendor payables
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleExportCsv}
                className="hidden @[840px]:inline-flex px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-700 dark:text-zinc-200 font-semibold text-xs items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>

              <button
                type="button"
                onClick={() => setIsImportModalOpen(true)}
                className="hidden @[840px]:inline-flex px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-700 dark:text-zinc-200 font-semibold text-xs items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>Import Partners CSV</span>
              </button>

              <button
                type="button"
                onClick={handleOpenAddVendor}
                className="hidden @[840px]:inline-flex px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1C1C22] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-700 dark:text-zinc-200 font-semibold text-xs items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>Add Lab Partner</span>
              </button>

              <div className="@[840px]:hidden shrink-0">
                <DentalActionMenu
                  ariaLabel="Lab tracker actions"
                  buttonClassName="w-8 h-8 rounded-xl bg-white dark:bg-[#1C1C22]"
                  items={[
                    {
                      id: 'add-vendor',
                      label: 'Add Lab Partner',
                      icon: <Plus className="w-3.5 h-3.5" />,
                      onClick: handleOpenAddVendor
                    },
                    {
                      id: 'import-partners',
                      label: 'Import Partners CSV',
                      icon: <Upload className="w-3.5 h-3.5" />,
                      onClick: () => setIsImportModalOpen(true)
                    },
                    {
                      id: 'export-csv',
                      label: 'Export CSV',
                      icon: <Download className="w-3.5 h-3.5" />,
                      onClick: handleExportCsv
                    }
                  ]}
                />
              </div>

              <button
                type="button"
                onClick={handleOpenNewOrder}
                className="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Lab Order</span>
              </button>
            </div>
          </div>

          {/* Crisp Switcher, Search & Status Filter Toolbar */}
          <div className="flex flex-col @[940px]:flex-row @[940px]:items-center justify-between gap-3 p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10">
            <div className="flex flex-col @[640px]:flex-row @[640px]:items-center gap-2.5 flex-1 min-w-0">
              <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-[#24242B] p-1 rounded-xl max-w-full overflow-x-auto scrollbar-none shrink-0 self-start @[640px]:self-auto">
                <button
                  type="button"
                  onClick={() => setActiveSection('orders')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                    activeSection === 'orders'
                      ? 'bg-white dark:bg-[#121216] text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Lab Orders ({labOrders.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSection('vendors')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                    activeSection === 'vendors'
                      ? 'bg-white dark:bg-[#121216] text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Lab Partners and Payables ({vendors.length})
                </button>
              </div>

              <div className="relative flex-1 min-w-[180px] @[640px]:max-w-sm">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder={
                    activeSection === 'orders'
                      ? 'Search patient, lab, shade, or prosthetic'
                      : 'Search lab partner, city, or specialty'
                  }
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200/90 dark:border-white/12 bg-slate-50/90 dark:bg-[#24242B] text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none transition-[border-color,box-shadow]"
                />
              </div>
            </div>

            <div className="flex items-center justify-between @[940px]:justify-end gap-2 min-w-0">
              {activeSection === 'orders' && (
                <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-[#24242B] p-1 rounded-xl max-w-full overflow-x-auto scrollbar-none min-w-0">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'sent_to_lab', label: 'Sent' },
                      { id: 'in_fabrication', label: 'Fabricating' },
                      { id: 'received_at_clinic', label: 'Ready' },
                      { id: 'cemented_fitted', label: 'Fitted' }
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
              )}

              <button
                type="button"
                onClick={onRefresh}
                className="p-2 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-600 dark:text-zinc-300 transition cursor-pointer shrink-0"
                title="Refresh Lab Data"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* SECTION 1: LAB ORDERS */}
          {activeSection === 'orders' && (
            <div className="space-y-3">
              {selectedOrderIds.length > 0 && (
                <div className="p-3 bg-slate-100 dark:bg-[#24242B] text-slate-900 dark:text-white rounded-2xl border border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="text-teal-600 dark:text-teal-400 font-bold text-xs tabular-nums">
                      {selectedOrderIds.length} Selected
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 hidden @[560px]:inline tabular-nums">
                      {selectedOrderIds.length} of {filteredOrders.length} orders
                    </span>
                    <button
                      type="button"
                      onClick={toggleSelectAllOrders}
                      className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                    >
                      {isAllOrdersSelected
                        ? 'Deselect All'
                        : `Select All (${filteredOrders.length})`}
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedOrderIds([])}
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
                      <span>Delete Selected ({selectedOrderIds.length})</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Desktop Table */}
              <div className="hidden @[560px]:block bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden">
                <div className="overflow-x-hidden">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-[#121216] text-[11px] font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-white/10">
                        <th className="py-3 pl-4 pr-1 w-9">
                          <input
                            type="checkbox"
                            checked={isAllOrdersSelected}
                            ref={el => {
                              if (el) el.indeterminate = isSomeOrdersSelected;
                            }}
                            onChange={toggleSelectAllOrders}
                            className={DENTAL_CHECKBOX_CLASS}
                            title={isAllOrdersSelected ? 'Deselect all' : 'Select all'}
                          />
                        </th>
                        <th className="hidden @[980px]:table-cell py-3 px-3">Order ID</th>
                        <th className="py-3 px-3">Patient</th>
                        <th className="hidden @[780px]:table-cell py-3 px-3">FDI Tooth #</th>
                        <th className="py-3 px-3">Prosthetic and Shade</th>
                        <th className="hidden @[860px]:table-cell py-3 px-3">Lab Partner</th>
                        <th className="py-3 px-3 text-right whitespace-nowrap">Lab Cost (₹)</th>
                        <th className="hidden @[920px]:table-cell py-3 px-3 whitespace-nowrap">Expected</th>
                        <th className="py-3 pr-4 pl-2 text-right whitespace-nowrap">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/10">
                      {filteredOrders.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="py-10 text-center text-slate-400 dark:text-zinc-500">
                            No lab orders match the current filter
                          </td>
                        </tr>
                      ) : (
                        filteredOrders.map(order => {
                          const orderId = getOrderId(order);
                          const isSelected = Boolean(orderId) && selectedOrderIds.includes(orderId);
                          const isInspecting =
                            inspectorMode === 'edit_order' &&
                            editingOrder &&
                            getOrderId(editingOrder) === orderId;
                          return (
                            <tr
                              key={orderId}
                              onClick={() => handleOpenEditOrder(order)}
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
                                  disabled={!orderId}
                                  checked={isSelected}
                                  onChange={() => orderId && toggleSelectOrder(orderId)}
                                  className={DENTAL_CHECKBOX_CLASS}
                                />
                              </td>
                              <td className="hidden @[980px]:table-cell py-3 px-3 tabular-nums font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                                {String(orderId).slice(-8)}
                              </td>
                              <td className="py-3 px-3 font-medium text-slate-800 dark:text-slate-200 min-w-0 max-w-[190px] @[860px]:max-w-none">
                                <div className="truncate">{order.patientName}</div>
                                <div className="text-[11px] text-slate-400 truncate tabular-nums">
                                  <span>{getStatusLabel(order.status)}</span>
                                  {order.labName && (
                                    <span className="@[860px]:hidden"> · {order.labName}</span>
                                  )}
                                  {order.expectedDate && (
                                    <span className="@[920px]:hidden">
                                      {' '}
                                      · Due {formatIsoDate(order.expectedDate)}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="hidden @[780px]:table-cell py-3 px-3 tabular-nums text-teal-600 dark:text-teal-400 font-semibold whitespace-nowrap">
                                #{(order.toothNumbers || []).join(', #')}
                              </td>
                              <td className="py-3 px-3 min-w-0 max-w-[180px] @[780px]:max-w-none">
                                <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                                  {order.itemType}
                                </div>
                                <div className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 truncate tabular-nums">
                                  <span>Shade {order.shade}</span>
                                  <span className="@[780px]:hidden ml-1.5 text-teal-600 dark:text-teal-400">
                                    · #{(order.toothNumbers || []).join(', #')}
                                  </span>
                                </div>
                              </td>
                              <td className="hidden @[860px]:table-cell py-3 px-3 text-slate-600 dark:text-slate-400">
                                {order.labName}
                              </td>
                              <td className="py-3 px-3 text-right tabular-nums font-bold text-slate-900 dark:text-white whitespace-nowrap">
                                ₹{Number(order.cost || 0).toLocaleString('en-IN')}
                              </td>
                              <td className="hidden @[920px]:table-cell py-3 px-3 tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                {formatIsoDate(order.expectedDate)}
                              </td>
                              <td className="py-3 pr-4 pl-2 text-right whitespace-nowrap" onClick={e => e.stopPropagation()}>
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  {renderOrderStageCta(order)}
                                  <DentalActionMenu
                                    items={renderOrderMenu(order)}
                                    ariaLabel={`Actions for lab order ${order.patientName}`}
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

              {/* Mobile Lab Orders Cards */}
              <div className="@[560px]:hidden space-y-2.5">
                {filteredOrders.length === 0 ? (
                  <div className="p-8 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 text-center text-xs text-slate-400 dark:text-zinc-500">
                    No lab orders match the current filter
                  </div>
                ) : (
                  filteredOrders.map(order => {
                    const orderId = getOrderId(order);
                    const isSelected = Boolean(orderId) && selectedOrderIds.includes(orderId);
                    return (
                      <div
                        key={orderId}
                        onClick={() => handleOpenEditOrder(order)}
                        className={`p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border space-y-2 cursor-pointer ${
                          isSelected
                            ? 'border-slate-400 dark:border-white/30 bg-slate-50/80 dark:bg-white/[0.04]'
                            : 'border-slate-200/80 dark:border-white/10'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onClick={e => e.stopPropagation()}
                              onChange={() => orderId && toggleSelectOrder(orderId)}
                              className={`mt-0.5 shrink-0 ${DENTAL_CHECKBOX_CLASS}`}
                            />
                            <div className="min-w-0">
                              <div className="font-semibold text-xs text-slate-900 dark:text-white truncate">
                                {order.patientName} · #{(order.toothNumbers || []).join(', #')}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                                {order.itemType} · Shade {order.shade}
                              </div>
                              <div className="text-[11px] text-slate-400 tabular-nums truncate">
                                {order.labName} · Due {formatIsoDate(order.expectedDate)}
                              </div>
                            </div>
                          </div>
                          <span className="tabular-nums text-xs font-bold text-slate-900 dark:text-white shrink-0">
                            ₹{Number(order.cost || 0).toLocaleString('en-IN')}
                          </span>
                        </div>

                        <div
                          className="flex items-center justify-between gap-2 pt-1"
                          onClick={e => e.stopPropagation()}
                        >
                          <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                            {getStatusLabel(order.status)}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {renderOrderStageCta(order)}
                            <DentalActionMenu
                              items={renderOrderMenu(order)}
                              ariaLabel={`Actions for lab order ${order.patientName}`}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* SECTION 2: LAB PARTNERS & PAYABLES */}
          {activeSection === 'vendors' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-500 dark:text-zinc-400">
                <span>
                  {filteredVendors.length} registered lab and supply partners
                </span>
                <span className="tabular-nums">
                  Total Outstanding Payables:{' '}
                  <strong className="text-rose-600 dark:text-rose-400 font-bold">
                    ₹{totalVendorPayables.toLocaleString('en-IN')}
                  </strong>
                </span>
              </div>

              {filteredVendors.length === 0 ? (
                <div className="p-10 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 text-center text-xs text-slate-400 dark:text-zinc-500">
                  No lab partners found
                </div>
              ) : (
                <div className="grid grid-cols-1 @[560px]:grid-cols-2 @[920px]:grid-cols-3 gap-3">
                  {filteredVendors.map(ven => {
                    const venId = getVendorId(ven);
                    const isInspecting =
                      (inspectorMode === 'vendor_form' && editingVendor && getVendorId(editingVendor) === venId) ||
                      (inspectorMode === 'settle_payable' && payingVendor && getVendorId(payingVendor) === venId);
                    return (
                      <div
                        key={venId}
                        onClick={() => handleOpenEditVendor(ven)}
                        className={`p-4 rounded-2xl bg-white dark:bg-[#1C1C22] border space-y-2.5 cursor-pointer transition ${
                          isInspecting
                            ? 'border-slate-400 dark:border-white/30 bg-slate-50/70 dark:bg-white/[0.04]'
                            : 'border-slate-200/80 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 dark:text-white truncate">
                              {ven.name}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                              {formatVendorCategory(ven.category)} · {ven.city || 'Clinic Partner'}
                              {ven.turnaroundDays ? ` · ${ven.turnaroundDays}d TAT` : ''}
                            </div>
                          </div>

                          <span className="text-[11px] text-amber-500 font-semibold flex items-center gap-0.5 shrink-0 tabular-nums">
                            <Star className="w-3 h-3 fill-amber-500" />
                            <span>{ven.rating ?? 4.8}</span>
                          </span>
                        </div>

                        {ven.specialties && ven.specialties.length > 0 && (
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                            {ven.specialties.join(', ')}
                          </div>
                        )}

                        <div className="flex items-center justify-between text-[11px] pt-1">
                          <span className="text-slate-400 tabular-nums">
                            {ven.contactPerson || 'Operations'} · {ven.phone || 'No phone'}
                          </span>
                          <span className="tabular-nums font-bold text-rose-600 dark:text-rose-400">
                            Due ₹{Number(ven.outstandingPayables || 0).toLocaleString('en-IN')}
                          </span>
                        </div>

                        <div
                          className="flex items-center justify-between gap-2 pt-1"
                          onClick={e => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => handleOpenSettlePayable(ven)}
                            className="px-2.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-[11px] flex items-center gap-1.5 cursor-pointer"
                          >
                            <Wallet className="w-3 h-3" />
                            <span>Settle Payable</span>
                          </button>

                          <DentalActionMenu
                            items={renderVendorMenu(ven)}
                            ariaLabel={`Actions for ${ven.name}`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
          </div>
        </div>

        {/* Right Split Inspector */}
        <DentalSplitInspector
          isOpen={inspectorMode !== null}
          onClose={closeInspector}
          title={
            inspectorMode === 'new_order'
              ? 'New Lab Order'
              : inspectorMode === 'edit_order'
              ? `Edit Order: ${editingOrder?.patientName || ''}`
              : inspectorMode === 'vendor_form'
              ? editingVendor
                ? 'Edit Lab Partner'
                : 'Add Lab Partner'
              : inspectorMode === 'settle_payable'
              ? `Settle Payable: ${payingVendor?.name || ''}`
              : 'Lab Details'
          }
          subtitle={
            inspectorMode === 'settle_payable' && payingVendor
              ? `Outstanding ₹${Number(payingVendor.outstandingPayables || 0).toLocaleString('en-IN')}`
              : inspectorMode === 'edit_order' && editingOrder
              ? `${editingOrder.itemType} · Shade ${editingOrder.shade}`
              : undefined
          }
          panelKey={`${inspectorMode || 'none'}-${
            editingOrder ? getOrderId(editingOrder) : editingVendor ? getVendorId(editingVendor) : payingVendor ? getVendorId(payingVendor) : 'new'
          }`}
        >
          {/* MODE 1: NEW LAB ORDER */}
          {inspectorMode === 'new_order' && (
            <form onSubmit={handleCreateOrder} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Select Registered Patient
                </label>
                <DentalSelect
                  value={newOrderForm.customerId}
                  onChange={val => {
                    const cust = patients.find(p => p.customerId === val);
                    if (cust) {
                      setNewOrderForm(prev => ({
                        ...prev,
                        customerId: cust.customerId,
                        patientName: cust.name,
                        patientPhone: cust.phone
                      }));
                    } else {
                      setNewOrderForm(prev => ({ ...prev, customerId: '' }));
                    }
                  }}
                  searchable
                  searchPlaceholder="Search patient by name or phone"
                  placeholder="Select patient or enter name below"
                  emptyText="No registered patients found"
                  className="w-full"
                  options={[
                    ...(newOrderForm.customerId
                      ? [{ value: '', label: 'Manual entry (clear selection)' }]
                      : []),
                    ...patients.map(p => ({
                      value: p.customerId,
                      label: p.name,
                      sublabel: p.phone || undefined
                    }))
                  ]}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Patient Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newOrderForm.patientName}
                    onChange={e =>
                      setNewOrderForm(prev => ({ ...prev, patientName: e.target.value }))
                    }
                    placeholder="Patient full name"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    FDI Tooth # *
                  </label>
                  <input
                    type="text"
                    required
                    value={newOrderForm.toothNumbers}
                    onChange={e =>
                      setNewOrderForm(prev => ({ ...prev, toothNumbers: e.target.value }))
                    }
                    placeholder="e.g. 16, 21, 36"
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Prosthetic Type
                  </label>
                  <DentalSelect
                    value={newOrderForm.itemType}
                    onChange={val => setNewOrderForm(prev => ({ ...prev, itemType: val }))}
                    searchable={false}
                    className="w-full"
                    options={[
                      { value: 'Zirconia Crown', label: 'Zirconia Crown' },
                      { value: 'PFM Crown', label: 'PFM Crown' },
                      { value: 'Implant Abutment', label: 'Implant Abutment' },
                      { value: 'Clear Aligner Set', label: 'Clear Aligner Set' },
                      { value: 'Complete Denture', label: 'Complete Denture' }
                    ]}
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Vita Shade
                  </label>
                  <DentalSelect
                    value={newOrderForm.shade}
                    onChange={val => setNewOrderForm(prev => ({ ...prev, shade: val }))}
                    searchable={false}
                    className="w-full"
                    options={[
                      { value: 'A1', label: 'A1 (Light Natural)' },
                      { value: 'A2', label: 'A2 (Universal Natural)' },
                      { value: 'A3', label: 'A3 (Medium Natural)' },
                      { value: 'A3.5', label: 'A3.5 (Dark Natural)' },
                      { value: 'B1', label: 'B1 (Bright)' },
                      { value: 'B2', label: 'B2 (Warm)' },
                      { value: 'Bleach', label: 'Bleach Shade' }
                    ]}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Dental Lab Partner
                  </label>
                  {vendors.length > 0 ? (
                    <DentalSelect
                      value={newOrderForm.labName}
                      onChange={val => setNewOrderForm(prev => ({ ...prev, labName: val }))}
                      searchable
                      searchPlaceholder="Search lab partner or city"
                      placeholder="Select dental lab partner"
                      className="w-full"
                      options={vendors.map(v => ({
                        value: v.name,
                        label: v.name,
                        sublabel:
                          [v.city, v.turnaroundDays ? `${v.turnaroundDays}d TAT` : '']
                            .filter(Boolean)
                            .join(' · ') || undefined
                      }))}
                    />
                  ) : (
                    <input
                      type="text"
                      required
                      value={newOrderForm.labName}
                      onChange={e =>
                        setNewOrderForm(prev => ({ ...prev, labName: e.target.value }))
                      }
                      placeholder="Lab Partner Name"
                      className={inputClass}
                    />
                  )}
                </div>

                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Lab Cost (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={newOrderForm.cost}
                    onChange={e =>
                      setNewOrderForm(prev => ({ ...prev, cost: Number(e.target.value) || 0 }))
                    }
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Expected Delivery Date
                </label>
                <input
                  type="date"
                  required
                  value={newOrderForm.expectedDate}
                  onChange={e =>
                    setNewOrderForm(prev => ({ ...prev, expectedDate: e.target.value }))
                  }
                  className={`${inputClass} tabular-nums`}
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Technician Notes
                </label>
                <textarea
                  rows={2}
                  value={newOrderForm.notes}
                  onChange={e => setNewOrderForm(prev => ({ ...prev, notes: e.target.value }))}
                  placeholder="Lingual relief, margin specifications, bite check notes"
                  className={`${inputClass} resize-none`}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeInspector}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? 'Sending...' : 'Send Work to Lab'}
                </button>
              </div>
            </form>
          )}

          {/* MODE 2: EDIT LAB ORDER */}
          {inspectorMode === 'edit_order' && editingOrder && (
            <form onSubmit={handleSaveOrderEdit} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Prosthetic Type
                  </label>
                  <input
                    type="text"
                    required
                    value={editingOrder.itemType}
                    onChange={e => setEditingOrder({ ...editingOrder, itemType: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Vita Shade
                  </label>
                  <input
                    type="text"
                    value={editingOrder.shade}
                    onChange={e => setEditingOrder({ ...editingOrder, shade: e.target.value })}
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  FDI Tooth Numbers
                </label>
                <input
                  type="text"
                  value={editingTeethInput}
                  onChange={e => setEditingTeethInput(e.target.value)}
                  placeholder="e.g. 16, 21"
                  className={`${inputClass} tabular-nums`}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Lab Partner
                  </label>
                  <input
                    type="text"
                    required
                    value={editingOrder.labName}
                    onChange={e => setEditingOrder({ ...editingOrder, labName: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Lab Cost (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={editingOrder.cost}
                    onChange={e =>
                      setEditingOrder({ ...editingOrder, cost: Number(e.target.value || 0) })
                    }
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Expected Date
                  </label>
                  <input
                    type="date"
                    required
                    value={formatIsoDate(editingOrder.expectedDate)}
                    onChange={e =>
                      setEditingOrder({ ...editingOrder, expectedDate: e.target.value })
                    }
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Stage
                  </label>
                  <DentalSelect
                    value={editingOrder.status}
                    onChange={val =>
                      setEditingOrder({
                        ...editingOrder,
                        status: val as DentalLabOrder['status']
                      })
                    }
                    searchable={false}
                    className="w-full"
                    options={[
                      { value: 'sent_to_lab', label: 'Sent to Lab' },
                      { value: 'in_fabrication', label: 'In Fabrication' },
                      { value: 'received_at_clinic', label: 'Received at Clinic' },
                      { value: 'cemented_fitted', label: 'Fitted and Cemented' }
                    ]}
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Technician Notes
                </label>
                <textarea
                  rows={2}
                  value={editingOrder.notes || ''}
                  onChange={e => setEditingOrder({ ...editingOrder, notes: e.target.value })}
                  placeholder="Shade, contour, or delivery notes"
                  className={`${inputClass} resize-none`}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeInspector}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? 'Saving...' : 'Update Lab Order'}
                </button>
              </div>
            </form>
          )}

          {/* MODE 3: ADD / EDIT LAB PARTNER */}
          {inspectorMode === 'vendor_form' && (
            <form onSubmit={handleSaveVendor} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Partner Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={vendorForm.name}
                    onChange={e => setVendorForm({ ...vendorForm, name: e.target.value })}
                    placeholder="e.g. DentCare Dental Lab"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Category
                  </label>
                  <DentalSelect
                    value={vendorForm.category}
                    onChange={val =>
                      setVendorForm({
                        ...vendorForm,
                        category: val as DentalVendor['category']
                      })
                    }
                    searchable={false}
                    className="w-full"
                    options={[
                      { value: 'dental_lab', label: 'Dental Lab' },
                      { value: 'dental_materials', label: 'Dental Materials' },
                      { value: 'pharma', label: 'Pharma' },
                      { value: 'equipment', label: 'Equipment' }
                    ]}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Contact Person
                  </label>
                  <input
                    type="text"
                    value={vendorForm.contactPerson}
                    onChange={e => setVendorForm({ ...vendorForm, contactPerson: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Phone
                  </label>
                  <input
                    type="text"
                    value={vendorForm.phone}
                    onChange={e => setVendorForm({ ...vendorForm, phone: e.target.value })}
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    City
                  </label>
                  <input
                    type="text"
                    value={vendorForm.city}
                    onChange={e => setVendorForm({ ...vendorForm, city: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    TAT (Days)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={vendorForm.turnaroundDays}
                    onChange={e =>
                      setVendorForm({
                        ...vendorForm,
                        turnaroundDays: Number(e.target.value || 0)
                      })
                    }
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Payable (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={vendorForm.outstandingPayables}
                    onChange={e =>
                      setVendorForm({
                        ...vendorForm,
                        outstandingPayables: Number(e.target.value || 0)
                      })
                    }
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Specialties (comma separated)
                </label>
                <input
                  type="text"
                  value={vendorForm.specialties}
                  onChange={e => setVendorForm({ ...vendorForm, specialties: e.target.value })}
                  placeholder="Zirconia Crowns, Aligners, Implant Prosthetics"
                  className={inputClass}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeInspector}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? 'Saving...' : editingVendor ? 'Update Partner' : 'Add Partner'}
                </button>
              </div>
            </form>
          )}

          {/* MODE 4: SETTLE VENDOR PAYABLE */}
          {inspectorMode === 'settle_payable' && payingVendor && (
            <form onSubmit={handleSettlePayable} className="space-y-3.5 text-xs">
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Settlement Amount (₹)
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={payForm.amount || ''}
                  onChange={e =>
                    setPayForm({ ...payForm, amount: Number(e.target.value || 0) })
                  }
                  className={`${inputClass} tabular-nums font-bold text-base`}
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Payment Mode
                </label>
                <DentalSelect
                  value={payForm.mode}
                  onChange={val =>
                    setPayForm({
                      ...payForm,
                      mode: val as 'bank_transfer' | 'upi' | 'card' | 'cash'
                    })
                  }
                  searchable={false}
                  className="w-full"
                  options={[
                    { value: 'bank_transfer', label: 'NEFT / Bank Transfer' },
                    { value: 'upi', label: 'UPI' },
                    { value: 'card', label: 'Card' },
                    { value: 'cash', label: 'Cash' }
                  ]}
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Transaction Reference
                </label>
                <input
                  type="text"
                  value={payForm.reference}
                  onChange={e => setPayForm({ ...payForm, reference: e.target.value })}
                  placeholder="UTR / Reference ID"
                  className={`${inputClass} tabular-nums`}
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Settlement Note
                </label>
                <input
                  type="text"
                  value={payForm.notes}
                  onChange={e => setPayForm({ ...payForm, notes: e.target.value })}
                  placeholder="Monthly lab bill batch reference"
                  className={inputClass}
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={payForm.logExpense}
                  onChange={e => setPayForm({ ...payForm, logExpense: e.target.checked })}
                  className={DENTAL_CHECKBOX_CLASS}
                />
                <span>Also record in Clinic Expenses ledger</span>
              </label>

              {payingVendor.payments && payingVendor.payments.length > 0 && (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#121216] space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                    Recent Settlements
                  </div>
                  {payingVendor.payments.slice(-3).reverse().map((p, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between text-[11px] text-slate-600 dark:text-zinc-300 tabular-nums"
                    >
                      <span>
                        {formatIsoDate(p.paidAt)} · {p.mode.toUpperCase()}
                      </span>
                      <span className="font-semibold">
                        ₹{Number(p.amount || 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeInspector}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? 'Recording...' : 'Record Settlement'}
                </button>
              </div>
            </form>
          )}
        </DentalSplitInspector>
      </div>

      {/* Batch Delete Lab Orders Confirmation Modal */}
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
                    Delete {selectedOrderIds.length} Selected Lab Orders
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Permanently remove these commercial lab and prosthetics records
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
                  onClick={handleBatchDeleteOrders}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  {isBatchDeleting ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isBatchDeleting ? 'Deleting...' : `Confirm Delete (${selectedOrderIds.length})`}
                  </span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Bulk CSV Import Modal for Lab Partners */}
      <BulkCsvImporterModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        entityType="vendors"
        branchId={activeBranchId}
        onImported={onRefresh}
      />
    </MotionConfig>
  );
};

export default DentalLabTrackerView;
