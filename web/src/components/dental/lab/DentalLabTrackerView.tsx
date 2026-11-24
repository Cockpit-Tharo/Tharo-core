'use client';

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import {
  Truck,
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
  PackageCheck,
  PanelLeftClose,
  Table as TableIcon,
  LayoutGrid,
} from 'lucide-react';
import { DentalLabOrder, DentalVendor, DentalPatientEMR } from '@/types/dental';
import { apiClient } from '@/lib/api';
import {
  DENTAL_INPUT_CLASS,
  DENTAL_CHECKBOX_CLASS,
  DENTAL_ROW_CTA_CLASS,
  downloadCsvFile
} from '@/components/dental/shared/DentalMotionAndUI';
import { DentalSplitInspector } from '@/components/dental/shared/DentalInspectorContext';
import { DentalActionMenu, DentalActionMenuItem } from '@/components/dental/shared/DentalActionPopover';
import { DentalSelect } from '@/components/dental/shared/DentalSelect';
import { DentalDatePicker } from '@/components/dental/shared/DentalDatePicker';
import { DentalKpiCard, DentalKpiStrip } from '@/components/dental/shared/DentalKpiStrip';
import { DentalSegmentedControl } from '@/components/dental/shared/DentalSegmentedControl';
import { DentalPagedForm, DentalPagedFormBlock } from '@/components/dental/shared/DentalPagedForm';
import { DentalConfirmDialog } from '@/components/dental/shared/DentalConfirmPopover';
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
} from '@/components/dental/shared/DentalToolbarPrimitives';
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
  showKpiWidgets?: boolean;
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
  showKpiWidgets = true,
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

  // Section, Filters, Pagination & View Mode
  const [activeSection, setActiveSection] = useState<LabSectionTab>('orders');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<LabStatusFilter>('all');
  const [sortBy, setSortBy] = useState<'expected' | 'cost_desc' | 'patient_az'>('expected');
  const [viewMode, setViewMode] = useState<DentalViewMode>('table');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [openFilterSections, setOpenFilterSections] = useState({ stage: true, sort: true });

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

  const labStats = useMemo(() => {
    const activeOrders = labOrders.filter(
      o => o.status === 'sent_to_lab' || o.status === 'in_fabrication'
    ).length;
    const readyCount = labOrders.filter(o => o.status === 'received_at_clinic').length;
    const fittedCount = labOrders.filter(o => o.status === 'cemented_fitted').length;
    const totalVendorPayables = vendors.reduce(
      (sum, v) => sum + Number(v.outstandingPayables || 0),
      0
    );
    return { activeOrders, readyCount, fittedCount, totalVendorPayables };
  }, [labOrders, vendors]);

  const sortedOrders = useMemo(() => {
    return [...filteredOrders].sort((a, b) => {
      if (sortBy === 'cost_desc') return Number(b.cost || 0) - Number(a.cost || 0);
      if (sortBy === 'patient_az') return (a.patientName || '').localeCompare(b.patientName || '');
      return new Date(a.expectedDate || 0).getTime() - new Date(b.expectedDate || 0).getTime();
    });
  }, [filteredOrders, sortBy]);

  const sortedVendors = useMemo(() => {
    return [...filteredVendors].sort((a, b) => {
      if (sortBy === 'cost_desc') {
        return Number(b.outstandingPayables || 0) - Number(a.outstandingPayables || 0);
      }
      return (a.name || '').localeCompare(b.name || '');
    });
  }, [filteredVendors, sortBy]);

  const filterController = useDentalFilterController(
    'tharo_dental_lab_rail_open',
    true,
    inspectorMode !== null
  );
  const dynamicPageSize = useDentalDynamicPageSize({
    viewMode,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: inspectorMode !== null,
    hasKpiRow: showKpiWidgets,
    gridCardHeight: 205
  });
  const { pagedItems: pagedOrders, safePage: safeOrderPage } = paginateDentalItems(
    sortedOrders,
    currentPage,
    dynamicPageSize
  );
  const { pagedItems: pagedVendors, safePage: safeVendorPage } = paginateDentalItems(
    sortedVendors,
    currentPage,
    dynamicPageSize
  );

  const activeLabFilterCount =
    (activeSection === 'orders' && statusFilter !== 'all' ? 1 : 0) +
    (sortBy !== 'expected' ? 1 : 0);

  const handleResetLabFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setSortBy('expected');
    setCurrentPage(1);
  };

  const totalVendorPayables = labStats.totalVendorPayables;
  const inputClass = DENTAL_INPUT_CLASS;

  const newOrderBlocks: DentalPagedFormBlock[] = [
    {
      id: 'lab-new-patient-lookup',
      content: (
        <div className="text-xs">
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
      )
    },
    {
      id: 'lab-new-patient-name-tooth',
      content: (
        <div className="grid grid-cols-2 gap-3 text-xs">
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
      )
    },
    {
      id: 'lab-new-spec',
      content: (
        <div className="grid grid-cols-2 gap-3 text-xs">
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
      )
    },
    {
      id: 'lab-new-partner-cost',
      content: (
        <div className="grid grid-cols-2 gap-3 text-xs">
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
              Lab Cost (₹) *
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
      )
    },
    {
      id: 'lab-new-date',
      content: (
        <div className="text-xs">
          <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
            Expected Delivery Date *
          </label>
          <DentalDatePicker
            required
            value={newOrderForm.expectedDate}
            onChange={e =>
              setNewOrderForm(prev => ({ ...prev, expectedDate: e.target.value }))
            }
            className={`${inputClass} tabular-nums`}
          />
        </div>
      )
    },
    {
      id: 'lab-new-notes',
      content: (
        <div className="text-xs">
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
      )
    }
  ];

  const editOrderBlocks: DentalPagedFormBlock[] = editingOrder
    ? [
        {
          id: 'lab-edit-type-shade',
          content: (
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Prosthetic Type *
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
          )
        },
        {
          id: 'lab-edit-teeth',
          content: (
            <div className="text-xs">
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
          )
        },
        {
          id: 'lab-edit-partner-cost',
          content: (
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Lab Partner *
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
                  Lab Cost (₹) *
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
          )
        },
        {
          id: 'lab-edit-stage-date',
          content: (
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Expected Date *
                </label>
                <DentalDatePicker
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
          )
        },
        {
          id: 'lab-edit-notes',
          content: (
            <div className="text-xs">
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
          )
        }
      ]
    : [];

  const vendorFormBlocks: DentalPagedFormBlock[] = [
    {
      id: 'lab-ven-identity',
      content: (
        <div className="grid grid-cols-2 gap-3 text-xs">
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
      )
    },
    {
      id: 'lab-ven-contact',
      content: (
        <div className="grid grid-cols-2 gap-3 text-xs">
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
      )
    },
    {
      id: 'lab-ven-terms',
      content: (
        <div className="grid grid-cols-3 gap-2.5 text-xs">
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
      )
    },
    {
      id: 'lab-ven-spec',
      content: (
        <div className="text-xs">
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
      )
    }
  ];

  const settlePayableBlocks: DentalPagedFormBlock[] = payingVendor
    ? [
        {
          id: 'lab-pay-amount-mode',
          content: (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs items-end">
              <div className="flex flex-col justify-end">
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Amount (₹) *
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

              <div className="flex flex-col justify-end">
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Payment Mode *
                </label>
                <DentalSelect
                  value={payForm.mode}
                  required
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
            </div>
          )
        },
        {
          id: 'lab-pay-reference',
          content: (
            <div className="text-xs">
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
          )
        },
        {
          id: 'lab-pay-note-expense',
          content: (
            <div className="space-y-3 text-xs">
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
            </div>
          )
        }
      ]
    : [];

  return (
    <MotionConfig reducedMotion="user">
      <div className="@container w-full min-w-0 flex-1 min-h-0 flex flex-col gap-3.5">
        {/* Local fallback notice */}
        <AnimatePresence>
          {localNotice && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className={`shrink-0 px-4 py-2.5 rounded-2xl border text-xs font-medium flex items-center justify-between gap-2 ${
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

        {/* Collapsible Executive Lab KPI Strip */}
        <DentalKpiStrip visible={showKpiWidgets} columns={4}>
          <DentalKpiCard
            label="Total Lab Orders"
            value={labOrders.length}
            icon={<Truck className="w-4 h-4 text-teal-600 dark:text-teal-400" />}
            subtext={`${labStats.activeOrders} active in lab`}
            onClick={() => {
              setActiveSection('orders');
              setStatusFilter('all');
              setCurrentPage(1);
            }}
            isActive={false}
          />
          <DentalKpiCard
            label="In Fabrication"
            value={labStats.activeOrders}
            labelClassName="text-amber-600 dark:text-amber-400"
            valueClassName="text-amber-600 dark:text-amber-400"
            subtext="Sent or fabricating cases"
            onClick={() => {
              setActiveSection('orders');
              setStatusFilter(prev => (prev === 'in_fabrication' ? 'all' : 'in_fabrication'));
              setCurrentPage(1);
            }}
            isActive={activeSection === 'orders' && statusFilter === 'in_fabrication'}
          />
          <DentalKpiCard
            label="Ready at Clinic"
            value={labStats.readyCount}
            labelClassName="text-teal-700 dark:text-teal-400"
            valueClassName="text-teal-700 dark:text-teal-300"
            subtext={`${labStats.fittedCount} cemented & fitted`}
            onClick={() => {
              setActiveSection('orders');
              setStatusFilter(prev =>
                prev === 'received_at_clinic' ? 'all' : 'received_at_clinic'
              );
              setCurrentPage(1);
            }}
            isActive={activeSection === 'orders' && statusFilter === 'received_at_clinic'}
          />
          <DentalKpiCard
            label="Partner Payables"
            value={`₹${totalVendorPayables.toLocaleString('en-IN')}`}
            icon={<Wallet className="w-4 h-4 text-rose-500" />}
            labelClassName="text-rose-600 dark:text-rose-400"
            valueClassName="text-rose-600 dark:text-rose-400"
            subtext={`${vendors.length} registered lab partners`}
            onClick={() => {
              setActiveSection('vendors');
              setCurrentPage(1);
            }}
            isActive={activeSection === 'vendors'}
          />
        </DentalKpiStrip>

        {/* Split Workspace: Adaptive Filter Drawer + Orders/Vendors List + Paged Split Inspector */}
        <div className="relative flex items-stretch flex-1 min-h-0 min-w-0">
          <DentalAdaptiveFilterDrawer
            mode={filterController.mode}
            isDockedOpen={filterController.isDockedOpen}
            isOverlayOpen={filterController.isOverlayOpen}
            onCloseOverlay={filterController.closeOverlay}
            ariaLabel="Lab tracker filters"
          >
            <div className="px-3.5 py-2.5 border-b border-slate-200/75 dark:border-white/10 flex items-center justify-between gap-2 shrink-0">
              <span className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                Filters
              </span>
              <button
                type="button"
                onClick={
                  filterController.mode === 'docked'
                    ? filterController.toggleFilters
                    : filterController.closeOverlay
                }
                aria-label="Close filters panel"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:bg-white/70 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
              >
                {filterController.mode === 'docked' ? (
                  <PanelLeftClose className="w-3.5 h-3.5" />
                ) : (
                  <X className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto px-3 py-2.5 space-y-3">
              <DentalToolbarSearch
                value={searchQuery}
                onChange={val => {
                  setSearchQuery(val);
                  setCurrentPage(1);
                }}
                placeholder={
                  activeSection === 'orders'
                    ? 'Search patient, lab, shade...'
                    : 'Search lab partner, city...'
                }
              />

              {activeSection === 'orders' && (
                <DentalFilterDisclosureSection
                  title="Prosthetic Stage"
                  isOpen={openFilterSections.stage}
                  onToggle={() =>
                    setOpenFilterSections(prev => ({ ...prev, stage: !prev.stage }))
                  }
                  summary={statusFilter === 'all' ? 'All Stages' : getStatusLabel(statusFilter)}
                  headerAction={
                    activeLabFilterCount > 0 ? (
                      <button
                        type="button"
                        onClick={handleResetLabFilters}
                        className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                      >
                        Reset
                      </button>
                    ) : undefined
                  }
                >
                  {(
                    [
                      { id: 'all', label: 'All Stages', count: labOrders.length },
                      {
                        id: 'sent_to_lab',
                        label: 'Sent to Lab',
                        count: labOrders.filter(o => o.status === 'sent_to_lab').length
                      },
                      {
                        id: 'in_fabrication',
                        label: 'Fabricating',
                        count: labOrders.filter(o => o.status === 'in_fabrication').length
                      },
                      {
                        id: 'received_at_clinic',
                        label: 'Ready at Clinic',
                        count: labOrders.filter(o => o.status === 'received_at_clinic').length
                      },
                      {
                        id: 'cemented_fitted',
                        label: 'Fitted',
                        count: labOrders.filter(o => o.status === 'cemented_fitted').length
                      }
                    ] as const
                  ).map(opt => {
                    const active = statusFilter === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setStatusFilter(opt.id);
                          setCurrentPage(1);
                        }}
                        className={`w-full px-2.5 py-1.5 rounded-xl text-xs font-medium flex items-center justify-between transition cursor-pointer ${
                          active
                            ? 'bg-white dark:bg-[#24242B] text-teal-700 dark:text-teal-300 font-semibold shadow-2xs'
                            : 'text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                        }`}
                      >
                        <span className="truncate">{opt.label}</span>
                        <span className="text-[11px] text-slate-400 dark:text-zinc-500 tabular-nums">
                          {opt.count}
                        </span>
                      </button>
                    );
                  })}
                </DentalFilterDisclosureSection>
              )}

              <DentalFilterDisclosureSection
                title="Sort"
                isOpen={openFilterSections.sort}
                onToggle={() => setOpenFilterSections(prev => ({ ...prev, sort: !prev.sort }))}
                summary={
                  sortBy === 'cost_desc'
                    ? activeSection === 'orders'
                      ? 'Highest Lab Cost'
                      : 'Highest Payable'
                    : sortBy === 'patient_az'
                    ? 'Name (A-Z)'
                    : activeSection === 'orders'
                    ? 'Expected Date'
                    : 'Name (A-Z)'
                }
              >
                {(
                  [
                    {
                      id: 'expected',
                      label: activeSection === 'orders' ? 'Expected Date' : 'Partner Name (A-Z)'
                    },
                    {
                      id: 'cost_desc',
                      label: activeSection === 'orders' ? 'Highest Lab Cost' : 'Highest Payable'
                    },
                    ...(activeSection === 'orders'
                      ? [{ id: 'patient_az' as const, label: 'Patient (A-Z)' }]
                      : [])
                  ] as const
                ).map(opt => {
                  const active = sortBy === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setSortBy(opt.id);
                        setCurrentPage(1);
                      }}
                      className={`w-full px-2.5 py-1.5 rounded-xl text-xs font-medium text-left transition cursor-pointer ${
                        active
                          ? 'bg-white dark:bg-[#24242B] text-teal-700 dark:text-teal-300 font-semibold shadow-2xs'
                          : 'text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </DentalFilterDisclosureSection>
            </div>
          </DentalAdaptiveFilterDrawer>

          {/* Center Main Area */}
          <div className="flex-1 min-w-0 flex flex-col gap-3 min-h-0">
            <DentalToolbarBar className="shrink-0">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <DentalFiltersToggleButton
                  isOpen={filterController.isFilterVisible}
                  onClick={filterController.toggleFilters}
                  activeCount={activeLabFilterCount}
                  compact={filterController.isToolbarCompact}
                />

                <DentalSegmentedControl<LabSectionTab>
                  layoutId="dental-lab-section-mode"
                  ariaLabel="Lab section"
                  equalWidth={false}
                  value={activeSection}
                  onChange={next => {
                    setActiveSection(next);
                    setCurrentPage(1);
                  }}
                  options={[
                    { value: 'orders', label: `Lab Orders (${labOrders.length})` },
                    { value: 'vendors', label: `Lab Partners (${vendors.length})` }
                  ]}
                />

                {!filterController.isFilterVisible && (
                  <DentalToolbarSearch
                    compact={filterController.isToolbarCompact}
                    value={searchQuery}
                    onChange={val => {
                      setSearchQuery(val);
                      setCurrentPage(1);
                    }}
                    placeholder={activeSection === 'orders' ? 'Search order...' : 'Search partner...'}
                    className="w-36 @[640px]:w-44"
                  />
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <DentalListPagination
                  totalItems={
                    activeSection === 'orders' ? sortedOrders.length : sortedVendors.length
                  }
                  currentPage={activeSection === 'orders' ? safeOrderPage : safeVendorPage}
                  pageSize={dynamicPageSize}
                  onPageChange={setCurrentPage}
                />

                <DentalToolbarOverflowMenu
                  items={[
                    {
                      id: 'refresh-lab',
                      label: 'Refresh Lab Orders',
                      title: 'Refresh Lab Orders',
                      icon: <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />,
                      onClick: onRefresh,
                    },
                    {
                      id: 'export-lab-csv',
                      label: 'Export CSV',
                      title: 'Export CSV',
                      icon: <Download className="w-3.5 h-3.5" />,
                      onClick: handleExportCsv,
                    },
                    {
                      id: 'import-lab-partners',
                      label: 'Import Partners',
                      title: 'Import Partners',
                      icon: <Upload className="w-3.5 h-3.5" />,
                      onClick: () => setIsImportModalOpen(true),
                    },
                    {
                      id: 'add-lab-partner',
                      label: 'Add Lab Partner',
                      title: 'Add Lab Partner',
                      icon: <Wallet className="w-3.5 h-3.5" />,
                      onClick: handleOpenAddVendor,
                      hidden: activeSection !== 'orders',
                    },
                  ]}
                  viewToggle={{
                    layoutId: 'dental-lab-view-mode',
                    ariaLabel: 'Lab view mode',
                    value: viewMode,
                    onChange: (next) => {
                      setViewMode(next as DentalViewMode);
                      setCurrentPage(1);
                    },
                    options: [
                      { value: 'table', label: 'Table View', icon: <TableIcon className="w-3.5 h-3.5 shrink-0" /> },
                      { value: 'grid', label: 'Grid View', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                    ],
                  }}
                />

                {activeSection === 'orders' ? (
                  <DentalToolbarPrimaryButton
                    icon={<Plus className="w-3.5 h-3.5" />}
                    label="New Lab Order"
                    compact={filterController.isToolbarCompact}
                    onClick={handleOpenNewOrder}
                  />
                ) : (
                  <DentalToolbarPrimaryButton
                    icon={<Plus className="w-3.5 h-3.5" />}
                    label="Add Partner"
                    compact={filterController.isToolbarCompact}
                    onClick={handleOpenAddVendor}
                  />
                )}
              </div>
            </DentalToolbarBar>

            {/* Batch Selection Bar */}
            {activeSection === 'orders' && selectedOrderIds.length > 0 && (
              <div className="shrink-0 p-3 bg-slate-100 dark:bg-[#24242B] text-slate-900 dark:text-white rounded-2xl border border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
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

            {/* Scrollable Body */}
            <div className="flex-1 min-h-0 overflow-y-auto pr-0.5">
              {/* SECTION 1: LAB ORDERS */}
              {activeSection === 'orders' &&
                (viewMode === 'grid' ? (
                  pagedOrders.length === 0 ? (
                    <div className="p-10 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 text-center text-xs text-slate-400 dark:text-zinc-500">
                      No lab orders match the current filter
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 @[520px]:grid-cols-2 @[860px]:grid-cols-3 gap-3 pb-2">
                      {pagedOrders.map(order => {
                        const orderId = getOrderId(order);
                        const isSelected = Boolean(orderId) && selectedOrderIds.includes(orderId);
                        const isInspecting =
                          inspectorMode === 'edit_order' &&
                          editingOrder &&
                          getOrderId(editingOrder) === orderId;
                        return (
                          <div
                            key={orderId}
                            onClick={() => handleOpenEditOrder(order)}
                            className={`p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border transition cursor-pointer flex flex-col justify-between gap-2.5 shadow-2xs ${
                              isInspecting
                                ? 'border-teal-600 dark:border-teal-500 ring-1 ring-teal-500/20'
                                : isSelected
                                ? 'border-teal-500/70 bg-teal-50/30 dark:bg-teal-950/15'
                                : 'border-slate-200/80 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-2 min-w-0">
                                <input
                                  type="checkbox"
                                  disabled={!orderId}
                                  checked={isSelected}
                                  onClick={e => e.stopPropagation()}
                                  onChange={() => orderId && toggleSelectOrder(orderId)}
                                  className={`mt-0.5 shrink-0 ${DENTAL_CHECKBOX_CLASS}`}
                                />
                                <div className="min-w-0">
                                  <div className="font-semibold text-xs text-slate-900 dark:text-white truncate">
                                    {order.patientName} · #{(order.toothNumbers || []).join(', #')}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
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
                              className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-white/[0.06]"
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
                      })}
                    </div>
                  )
                ) : (
                  <>
                    {/* Desktop Table */}
                    <div className="hidden @[560px]:block bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden">
                      <div className="overflow-x-auto scrollbar-none">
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
                              <th className="hidden @[920px]:table-cell py-3 px-3">Lab Partner</th>
                              <th className="py-3 px-3 text-right">
                                Lab Cost (₹)
                              </th>
                              <th className="hidden @[980px]:table-cell py-3 px-3">
                                Expected
                              </th>
                              <th className="py-3 pr-4 pl-2 text-right">
                                Actions
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-white/10">
                            {pagedOrders.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={9}
                                  className="py-10 text-center text-slate-400 dark:text-zinc-500"
                                >
                                  No lab orders match the current filter
                                </td>
                              </tr>
                            ) : (
                              pagedOrders.map(order => {
                                const orderId = getOrderId(order);
                                const isSelected =
                                  Boolean(orderId) && selectedOrderIds.includes(orderId);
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
                                    <td
                                      className="py-3 pl-4 pr-1 w-9"
                                      onClick={e => e.stopPropagation()}
                                    >
                                      <input
                                        type="checkbox"
                                        disabled={!orderId}
                                        checked={isSelected}
                                        onChange={() => orderId && toggleSelectOrder(orderId)}
                                        className={DENTAL_CHECKBOX_CLASS}
                                      />
                                    </td>
                                    <td className="hidden @[980px]:table-cell py-3 px-3 tabular-nums font-semibold text-slate-900 dark:text-white">
                                      {String(orderId).slice(-8)}
                                    </td>
                                    <td className="py-3 px-3 font-medium text-slate-800 dark:text-slate-200 min-w-0">
                                      <div className="break-words leading-snug">{order.patientName}</div>
                                      <div className="text-[11px] text-slate-400 break-words leading-snug tabular-nums mt-0.5">
                                        <span>{getStatusLabel(order.status)}</span>
                                        {order.labName && (
                                          <span className="@[920px]:hidden"> · {order.labName}</span>
                                        )}
                                        {order.expectedDate && (
                                          <span className="@[980px]:hidden">
                                            {' '}
                                            · Due {formatIsoDate(order.expectedDate)}
                                          </span>
                                        )}
                                      </div>
                                    </td>
                                    <td className="hidden @[780px]:table-cell py-3 px-3 tabular-nums text-teal-600 dark:text-teal-400 font-semibold break-words">
                                      #{(order.toothNumbers || []).join(', #')}
                                    </td>
                                    <td className="py-3 px-3 min-w-0">
                                      <div className="font-semibold text-slate-800 dark:text-slate-200 break-words leading-snug">
                                        {order.itemType}
                                      </div>
                                      <div className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 break-words leading-snug tabular-nums mt-0.5">
                                        <span>Shade {order.shade}</span>
                                        <span className="@[780px]:hidden ml-1.5 text-teal-600 dark:text-teal-400">
                                          · #{(order.toothNumbers || []).join(', #')}
                                        </span>
                                      </div>
                                    </td>
                                    <td className="hidden @[920px]:table-cell py-3 px-3 text-slate-600 dark:text-slate-400 break-words leading-snug">
                                      {order.labName}
                                    </td>
                                    <td className="py-3 px-3 text-right tabular-nums font-bold text-slate-900 dark:text-white">
                                      ₹{Number(order.cost || 0).toLocaleString('en-IN')}
                                    </td>
                                    <td className="hidden @[980px]:table-cell py-3 px-3 tabular-nums text-slate-500 dark:text-slate-400">
                                      {formatIsoDate(order.expectedDate)}
                                    </td>
                                    <td
                                      className="py-3 pr-4 pl-2 text-right"
                                      onClick={e => e.stopPropagation()}
                                    >
                                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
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
                      {pagedOrders.length === 0 ? (
                        <div className="p-8 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 text-center text-xs text-slate-400 dark:text-zinc-500">
                          No lab orders match the current filter
                        </div>
                      ) : (
                        pagedOrders.map(order => {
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
                  </>
                ))}

              {/* SECTION 2: LAB PARTNERS & PAYABLES */}
              {activeSection === 'vendors' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-500 dark:text-zinc-400">
                    <span>{sortedVendors.length} registered lab and supply partners</span>
                    <span className="tabular-nums">
                      Total Outstanding Payables:{' '}
                      <strong className="text-rose-600 dark:text-rose-400 font-bold">
                        ₹{totalVendorPayables.toLocaleString('en-IN')}
                      </strong>
                    </span>
                  </div>

                  {pagedVendors.length === 0 ? (
                    <div className="p-10 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 text-center text-xs text-slate-400 dark:text-zinc-500">
                      No lab partners found
                    </div>
                  ) : viewMode === 'table' ? (
                    <div className="bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden">
                      <div className="overflow-x-auto scrollbar-none">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="bg-slate-50 dark:bg-[#121216] text-[11px] font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-white/10">
                              <th className="py-3 px-4">Partner</th>
                              <th className="hidden @[760px]:table-cell py-3 px-3">Specialties</th>
                              <th className="hidden @[860px]:table-cell py-3 px-3">Contact</th>
                              <th className="py-3 px-3 text-right">
                                Payable (₹)
                              </th>
                              <th className="py-3 px-4 text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-white/10">
                            {pagedVendors.map(ven => {
                              const venId = getVendorId(ven);
                              const isInspecting =
                                (inspectorMode === 'vendor_form' &&
                                  editingVendor &&
                                  getVendorId(editingVendor) === venId) ||
                                (inspectorMode === 'settle_payable' &&
                                  payingVendor &&
                                  getVendorId(payingVendor) === venId);
                              return (
                                <tr
                                  key={venId}
                                  onClick={() => handleOpenEditVendor(ven)}
                                  className={`transition cursor-pointer ${
                                    isInspecting
                                      ? 'bg-teal-50/70 dark:bg-teal-950/30'
                                      : 'hover:bg-slate-50/60 dark:hover:bg-[#24242B]/50'
                                  }`}
                                >
                                  <td className="py-3 px-4">
                                    <div className="font-semibold text-slate-900 dark:text-white flex flex-wrap items-center gap-1.5">
                                      <span className="break-words leading-snug">{ven.name}</span>
                                      <span className="text-[11px] text-amber-500 inline-flex items-center gap-0.5 tabular-nums">
                                        <Star className="w-3 h-3 fill-amber-500" />
                                        {ven.rating ?? 4.8}
                                      </span>
                                    </div>
                                    <div className="text-[11px] text-slate-400 break-words leading-snug mt-0.5">
                                      {formatVendorCategory(ven.category)} ·{' '}
                                      {ven.city || 'Clinic Partner'}
                                      {ven.turnaroundDays ? ` · ${ven.turnaroundDays}d TAT` : ''}
                                    </div>
                                  </td>
                                  <td className="hidden @[760px]:table-cell py-3 px-3 text-slate-500 dark:text-zinc-400 break-words leading-snug">
                                    {(ven.specialties || []).join(', ') || 'General prosthetics'}
                                  </td>
                                  <td className="hidden @[860px]:table-cell py-3 px-3 text-slate-500 dark:text-zinc-400 tabular-nums break-words leading-snug">
                                    {ven.contactPerson || 'Operations'} ·{' '}
                                    {ven.phone || 'No phone'}
                                  </td>
                                  <td className="py-3 px-3 text-right font-bold tabular-nums text-rose-600 dark:text-rose-400">
                                    ₹{Number(ven.outstandingPayables || 0).toLocaleString('en-IN')}
                                  </td>
                                  <td
                                    className="py-3 px-4 text-right"
                                    onClick={e => e.stopPropagation()}
                                  >
                                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => handleOpenSettlePayable(ven)}
                                        className={DENTAL_ROW_CTA_CLASS}
                                      >
                                        Settle
                                      </button>
                                      <DentalActionMenu
                                        items={renderVendorMenu(ven)}
                                        ariaLabel={`Actions for ${ven.name}`}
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
                  ) : (
                    <div className="grid grid-cols-1 @[560px]:grid-cols-2 @[920px]:grid-cols-3 gap-3 pb-2">
                      {pagedVendors.map(ven => {
                        const venId = getVendorId(ven);
                        const isInspecting =
                          (inspectorMode === 'vendor_form' &&
                            editingVendor &&
                            getVendorId(editingVendor) === venId) ||
                          (inspectorMode === 'settle_payable' &&
                            payingVendor &&
                            getVendorId(payingVendor) === venId);
                        return (
                          <div
                            key={venId}
                            onClick={() => handleOpenEditVendor(ven)}
                            className={`p-4 rounded-2xl bg-white dark:bg-[#1C1C22] border space-y-2.5 cursor-pointer transition ${
                              isInspecting
                                ? 'border-teal-600 dark:border-teal-500 ring-1 ring-teal-500/20'
                                : 'border-slate-200/80 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2 text-xs">
                              <div className="min-w-0">
                                <div className="font-bold text-slate-900 dark:text-white truncate">
                                  {ven.name}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                                  {formatVendorCategory(ven.category)} ·{' '}
                                  {ven.city || 'Clinic Partner'}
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

          {/* Right Paged Split Inspector */}
          <DentalSplitInspector
            isOpen={inspectorMode !== null}
            onClose={closeInspector}
            flushBody
            heightClassName="max-h-full"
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
              editingOrder
                ? getOrderId(editingOrder)
                : editingVendor
                ? getVendorId(editingVendor)
                : payingVendor
                ? getVendorId(payingVendor)
                : 'new'
            }`}
          >
            {inspectorMode === 'new_order' && (
              <DentalPagedForm
                blocks={newOrderBlocks}
                resetKey="lab-new-order"
                onSubmit={handleCreateOrder}
                onCancel={closeInspector}
                submitLabel="Send Work to Lab"
                submittingLabel="Sending..."
                isSubmitting={isSubmitting}
                submitIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
              />
            )}

            {inspectorMode === 'edit_order' && editingOrder && (
              <DentalPagedForm
                blocks={editOrderBlocks}
                resetKey={`lab-edit-${getOrderId(editingOrder)}`}
                onSubmit={handleSaveOrderEdit}
                onCancel={closeInspector}
                submitLabel="Update Lab Order"
                submittingLabel="Saving..."
                isSubmitting={isSubmitting}
                submitIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
              />
            )}

            {inspectorMode === 'vendor_form' && (
              <DentalPagedForm
                blocks={vendorFormBlocks}
                resetKey={editingVendor ? `ven-${getVendorId(editingVendor)}` : 'ven-new'}
                onSubmit={handleSaveVendor}
                onCancel={closeInspector}
                submitLabel={editingVendor ? 'Update Partner' : 'Add Partner'}
                submittingLabel="Saving..."
                isSubmitting={isSubmitting}
                submitIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
              />
            )}

            {inspectorMode === 'settle_payable' && payingVendor && (
              <DentalPagedForm
                blocks={settlePayableBlocks}
                resetKey={`pay-${getVendorId(payingVendor)}`}
                onSubmit={handleSettlePayable}
                onCancel={closeInspector}
                submitLabel="Record Settlement"
                submittingLabel="Recording..."
                isSubmitting={isSubmitting}
                submitIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
              />
            )}
          </DentalSplitInspector>
        </div>
      </div>

      {/* Unified Tahoe Batch Delete Confirmation Dialog */}
      <DentalConfirmDialog
        open={isBatchDeleteOpen}
        title={`Delete ${selectedOrderIds.length} Selected Lab Orders`}
        description="Permanently remove these commercial lab and prosthetics records"
        confirmLabel={`Confirm Delete (${selectedOrderIds.length})`}
        tone="danger"
        isBusy={isBatchDeleting}
        onConfirm={handleBatchDeleteOrders}
        onCancel={() => !isBatchDeleting && setIsBatchDeleteOpen(false)}
      />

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
