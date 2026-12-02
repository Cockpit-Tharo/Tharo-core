'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import { Tenant } from '@/types';
import { DentalInventoryItem } from '@/types/dental';
import { useBranch } from '@/context/BranchContext';
import { apiClient } from '@/lib/api';
import { TahoeSwitch } from '@/components/shared/TahoeSwitch';
import { BulkCsvImporterModal } from '../migration/BulkCsvImporterModal';
import {
  DENTAL_INPUT_CLASS,
  DENTAL_CHECKBOX_CLASS,
  DENTAL_ROW_CTA_CLASS,
  downloadCsvFile
} from '../shared/DentalMotionAndUI';
import { DentalSplitInspector } from '../shared/DentalInspectorContext';
import { DentalActionMenu } from '../shared/DentalActionPopover';
import { DentalSelect } from '../shared/DentalSelect';
import { DentalDatePicker } from '../shared/DentalDatePicker';
import { DentalKpiCard, DentalKpiStrip } from '../shared/DentalKpiStrip';
import { DentalSegmentedControl } from '../shared/DentalSegmentedControl';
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
  Plus,
  AlertTriangle,
  CheckCircle2,
  X,
  Edit2,
  Trash2,
  RefreshCw,
  PlusCircle,
  MinusCircle,
  Clock,
  MapPin,
  Truck,
  ArrowRight,
  AlertCircle,
  Send,
  PackageCheck,
  Upload,
  Download,
  SlidersHorizontal,
  PanelLeftClose,
  Table as TableIcon,
  LayoutGrid,
} from 'lucide-react';

export interface InventoryBranchOption {
  id?: string;
  branchId?: string;
  _id?: string;
  name?: string;
}

interface DentalInventoryViewProps {
  tenant?: Tenant | null;
  isDarkMode?: boolean;
  branchId?: string;
  branches?: InventoryBranchOption[];
  showKpiWidgets?: boolean;
}

export interface StockTransferLineItem {
  inventoryItemId: string;
  itemName: string;
  sku?: string;
  batchNumber?: string;
  quantity: number;
  unit?: string;
}

export interface StockTransferRecord {
  _id: string;
  transferNumber?: string;
  fromBranchId: string;
  toBranchId: string;
  items: StockTransferLineItem[];
  status: 'requested' | 'in_transit' | 'received' | 'cancelled' | string;
  notes?: string;
  requestedBy?: string;
  dispatchedAt?: string;
  receivedAt?: string;
  createdAt?: string;
}

const INVENTORY_CATEGORIES = [
  'All',
  'restorative',
  'endodontic',
  'surgical',
  'hygiene',
  'impression',
  'orthodontic',
  'anesthetic',
  'ppe_disposable'
];

function formatCategoryLabel(value: string): string {
  if (value === 'All') return 'All Categories';
  if (value === 'ppe_disposable') return 'PPE Disposable';
  return value
    .split('_')
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function formatTransferStatusLabel(status: string): string {
  switch (status) {
    case 'in_transit':
      return 'In Transit';
    case 'received':
      return 'Received';
    case 'cancelled':
      return 'Cancelled';
    case 'requested':
    default:
      return 'Requested';
  }
}

export const DentalInventoryView: React.FC<DentalInventoryViewProps> = ({
  branchId: propBranchId,
  branches: propBranches,
  showKpiWidgets = true
}) => {
  const { selectedBranchId, branches: contextBranches } = useBranch();
  const activeBranchId = propBranchId || selectedBranchId || 'branch_calicut';
  const availableBranches = useMemo<InventoryBranchOption[]>(
    () => (propBranches && propBranches.length > 0 ? propBranches : contextBranches) || [],
    [propBranches, contextBranches]
  );

  const getBranchId = (b: InventoryBranchOption | undefined): string =>
    String(b?.id || b?.branchId || b?._id || '');
  const getBranchName = useCallback(
    (id: string): string => {
      if (!id) return 'Clinic Branch';
      if (id === 'all') return 'All Branches';
      const found = availableBranches.find(
        (b: InventoryBranchOption) => b?.id === id || b?.branchId === id || b?._id === id
      );
      return found?.name || id;
    },
    [availableBranches]
  );

  const [activeView, setActiveView] = useState<'stock' | 'transfers'>('stock');
  const [items, setItems] = useState<DentalInventoryItem[]>([]);
  const [transfers, setTransfers] = useState<StockTransferRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingTransfers, setLoadingTransfers] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [stockAlertFilter, setStockAlertFilter] = useState<'all' | 'low' | 'expiring'>('all');
  const [sortBy, setSortBy] = useState<'name' | 'stock_asc' | 'value_desc' | 'expiry'>('name');
  const [transferSearchQuery, setTransferSearchQuery] = useState('');
  const [transferStatusFilter, setTransferStatusFilter] = useState<
    'all' | 'requested' | 'in_transit' | 'received' | 'cancelled'
  >('all');
  const [viewMode, setViewMode] = useState<DentalViewMode>('table');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [openFilterSections, setOpenFilterSections] = useState({
    category: true,
    stockStatus: true,
    sort: true,
    transferStatus: true
  });

  // Inline feedback banner
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const showNotice = useCallback((type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    setTimeout(() => {
      setNotice(prev => (prev?.text === text ? null : prev));
    }, 3800);
  }, []);

  // Split Inspector State ('item' | 'adjust' | 'transfer' | null)
  const [inspectorMode, setInspectorMode] = useState<'item' | 'adjust' | 'transfer' | null>(null);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  // Stock Item Form State
  const [editingItem, setEditingItem] = useState<DentalInventoryItem | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Batch Adjustment Form State
  const [adjustItem, setAdjustItem] = useState<DentalInventoryItem | null>(null);
  const [adjustDirection, setAdjustDirection] = useState<'add' | 'deduct'>('add');
  const [adjustAmount, setAdjustAmount] = useState<number>(1);
  const [adjustBatchNumber, setAdjustBatchNumber] = useState('');
  const [adjustExpiryDate, setAdjustExpiryDate] = useState('');
  const [isSubmittingAdjust, setIsSubmittingAdjust] = useState(false);

  // Stock Transfer Form State
  const [isSubmittingTransfer, setIsSubmittingTransfer] = useState(false);
  const [updatingTransferId, setUpdatingTransferId] = useState<string | null>(null);
  const [sourceBranchItems, setSourceBranchItems] = useState<DentalInventoryItem[]>([]);
  const [loadingSourceItems, setLoadingSourceItems] = useState(false);

  const [formData, setFormData] = useState({
    name: '',
    category: 'restorative' as DentalInventoryItem['category'],
    sku: '',
    currentStock: 10,
    minAlertThreshold: 4,
    unit: 'boxes',
    costPerUnit: 500,
    isSellable: false,
    sellingPrice: 0,
    supplierName: '',
    batchNumber: '',
    expiryDate: '',
    location: ''
  });

  const defaultFromBranch =
    activeBranchId !== 'all'
      ? activeBranchId
      : getBranchId(availableBranches[0]) || 'branch_calicut';
  const defaultToBranch =
    getBranchId(
      availableBranches.find((b: InventoryBranchOption) => getBranchId(b) !== defaultFromBranch)
    ) || '';

  const [transferForm, setTransferForm] = useState<{
    fromBranchId: string;
    toBranchId: string;
    notes: string;
    items: StockTransferLineItem[];
  }>({
    fromBranchId: defaultFromBranch,
    toBranchId: defaultToBranch,
    notes: '',
    items: []
  });
  const [pickerItemId, setPickerItemId] = useState('');
  const [pickerQty, setPickerQty] = useState<number>(1);

  const fetchInventory = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient(
        `/api/dental/inventory?branchId=${encodeURIComponent(activeBranchId)}`
      );
      if (res && Array.isArray(res.items)) {
        setItems(res.items);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not fetch inventory';
      showNotice('error', msg);
    } finally {
      setLoading(false);
    }
  }, [activeBranchId, showNotice]);

  const fetchTransfers = useCallback(async () => {
    setLoadingTransfers(true);
    try {
      const res = await apiClient(
        `/api/dental/stock-transfers?branchId=${encodeURIComponent(activeBranchId)}`
      );
      const list = res?.transfers || res?.stockTransfers || res?.data || [];
      if (Array.isArray(list)) {
        setTransfers(list);
      }
    } catch {
      // Handle quietly if endpoint has no records yet
    } finally {
      setLoadingTransfers(false);
    }
  }, [activeBranchId]);

  const fetchSourceBranchInventory = useCallback(async (branchIdToLoad: string) => {
    if (!branchIdToLoad) {
      setSourceBranchItems([]);
      return;
    }
    setLoadingSourceItems(true);
    try {
      const res = await apiClient(
        `/api/dental/inventory?branchId=${encodeURIComponent(branchIdToLoad)}`
      );
      if (res && Array.isArray(res.items)) {
        setSourceBranchItems(res.items);
      } else {
        setSourceBranchItems([]);
      }
    } catch {
      setSourceBranchItems([]);
    } finally {
      setLoadingSourceItems(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    apiClient(`/api/dental/inventory?branchId=${encodeURIComponent(activeBranchId)}`)
      .then(res => {
        if (active && res && Array.isArray(res.items)) {
          setItems(res.items);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          const msg = err instanceof Error ? err.message : 'Could not fetch inventory';
          showNotice('error', msg);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    apiClient(`/api/dental/stock-transfers?branchId=${encodeURIComponent(activeBranchId)}`)
      .then(res => {
        const list = res?.transfers || res?.stockTransfers || res?.data || [];
        if (active && Array.isArray(list)) {
          setTransfers(list);
        }
      })
      .catch(() => {
        // Handle quietly
      })
      .finally(() => {
        if (active) setLoadingTransfers(false);
      });

    return () => {
      active = false;
    };
  }, [activeBranchId, showNotice]);

  const handleOpenAddInspector = () => {
    setEditingItem(null);
    setFormData({
      name: '',
      category: 'restorative',
      sku: '',
      currentStock: 10,
      minAlertThreshold: 4,
      unit: 'boxes',
      costPerUnit: 500,
      isSellable: false,
      sellingPrice: 0,
      supplierName: '',
      batchNumber: '',
      expiryDate: '',
      location: ''
    });
    setInspectorMode('item');
  };

  const handleOpenEditInspector = (item: DentalInventoryItem) => {
    setEditingItem(item);
    setFormData({
      name: item.name,
      category: item.category,
      sku: item.sku || '',
      currentStock: item.currentStock,
      minAlertThreshold: item.minAlertThreshold,
      unit: item.unit,
      costPerUnit: item.costPerUnit,
      isSellable: Boolean(item.isSellable),
      sellingPrice: item.sellingPrice || 0,
      supplierName: item.supplierName || '',
      batchNumber: item.batchNumber || '',
      expiryDate: item.expiryDate ? new Date(item.expiryDate).toISOString().split('T')[0] : '',
      location: item.location || ''
    });
    setInspectorMode('item');
  };

  const handleOpenAdjustInspector = (item: DentalInventoryItem) => {
    setAdjustItem(item);
    setAdjustDirection('add');
    setAdjustAmount(1);
    setAdjustBatchNumber(item.batchNumber || '');
    setAdjustExpiryDate(
      item.expiryDate ? new Date(item.expiryDate).toISOString().split('T')[0] : ''
    );
    setInspectorMode('adjust');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) return;

    setIsSubmitting(true);
    const branchForWrite =
      activeBranchId !== 'all'
        ? activeBranchId
        : getBranchId(availableBranches[0]) || 'branch_calicut';

    try {
      if (editingItem) {
        await apiClient(`/api/dental/inventory/${editingItem._id}`, {
          method: 'PUT',
          body: JSON.stringify({ ...formData, branchId: editingItem.branchId || branchForWrite })
        });
        showNotice('success', `Updated "${formData.name}"`);
      } else {
        await apiClient('/api/dental/inventory', {
          method: 'POST',
          body: JSON.stringify({ ...formData, branchId: branchForWrite })
        });
        showNotice('success', `Added "${formData.name}" to inventory`);
      }
      setInspectorMode(null);
      fetchInventory();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not save inventory item';
      showNotice('error', msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustItem) return;
    const qty = Math.max(0, Number(adjustAmount) || 0);
    if (qty <= 0) {
      showNotice('error', 'Enter a quantity greater than zero');
      return;
    }
    const delta = adjustDirection === 'add' ? qty : -qty;
    if (adjustItem.currentStock + delta < 0) {
      showNotice('error', `Cannot deduct more than available ${adjustItem.currentStock} ${adjustItem.unit}`);
      return;
    }

    setIsSubmittingAdjust(true);
    try {
      await apiClient(`/api/dental/inventory/${adjustItem._id}`, {
        method: 'PUT',
        body: JSON.stringify({
          stockChange: delta,
          ...(adjustBatchNumber.trim() ? { batchNumber: adjustBatchNumber.trim() } : {}),
          ...(adjustExpiryDate ? { expiryDate: adjustExpiryDate } : {})
        })
      });
      setInspectorMode(null);
      showNotice(
        'success',
        `Adjusted "${adjustItem.name}" by ${delta >= 0 ? `+${delta}` : delta} ${adjustItem.unit}`
      );
      fetchInventory();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not adjust batch stock';
      showNotice('error', msg);
    } finally {
      setIsSubmittingAdjust(false);
    }
  };

  const handleQuickStockAdjust = async (item: DentalInventoryItem, delta: number) => {
    if (item.currentStock + delta < 0) return;
    try {
      await apiClient(`/api/dental/inventory/${item._id}`, {
        method: 'PUT',
        body: JSON.stringify({ stockChange: delta })
      });
      setItems(prev =>
        prev.map(i => (i._id === item._id ? { ...i, currentStock: i.currentStock + delta } : i))
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not adjust stock';
      showNotice('error', msg);
    }
  };

  const handleDeleteItem = async (item: DentalInventoryItem) => {
    try {
      await apiClient(`/api/dental/inventory/${item._id}`, {
        method: 'DELETE'
      });
      if (editingItem?._id === item._id || adjustItem?._id === item._id) {
        setInspectorMode(null);
      }
      showNotice('success', `Removed "${item.name}" from inventory`);
      fetchInventory();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not delete item';
      showNotice('error', msg);
    }
  };

  // Stock Transfer Handlers
  const handleOpenTransferInspector = () => {
    const srcBranch =
      activeBranchId !== 'all'
        ? activeBranchId
        : getBranchId(availableBranches[0]) || 'branch_calicut';
    const destCandidate = availableBranches.find(
      (b: InventoryBranchOption) => getBranchId(b) !== srcBranch
    );
    setTransferForm({
      fromBranchId: srcBranch,
      toBranchId: destCandidate ? getBranchId(destCandidate) : '',
      notes: '',
      items: []
    });
    setPickerItemId('');
    setPickerQty(1);
    setInspectorMode('transfer');
    fetchSourceBranchInventory(srcBranch);
  };

  const selectedSourceItem = useMemo(
    () => sourceBranchItems.find(i => i._id === pickerItemId) || null,
    [sourceBranchItems, pickerItemId]
  );

  const selectedSourceRemaining = useMemo(() => {
    if (!selectedSourceItem) return 0;
    const alreadyAdded =
      transferForm.items.find(l => l.inventoryItemId === selectedSourceItem._id)?.quantity || 0;
    return Math.max(0, selectedSourceItem.currentStock - alreadyAdded);
  }, [selectedSourceItem, transferForm.items]);

  const handleAddTransferItem = () => {
    if (!pickerItemId || !selectedSourceItem) return;
    if (selectedSourceRemaining <= 0) {
      showNotice('error', `No remaining stock available for "${selectedSourceItem.name}"`);
      return;
    }
    const qty = Math.min(selectedSourceRemaining, Math.max(1, Math.floor(Number(pickerQty) || 1)));

    setTransferForm(prev => {
      const exists = prev.items.some(i => i.inventoryItemId === selectedSourceItem._id);
      if (exists) {
        return {
          ...prev,
          items: prev.items.map(i =>
            i.inventoryItemId === selectedSourceItem._id
              ? {
                  ...i,
                  quantity: Math.min(selectedSourceItem.currentStock, i.quantity + qty)
                }
              : i
          )
        };
      }
      return {
        ...prev,
        items: [
          ...prev.items,
          {
            inventoryItemId: selectedSourceItem._id,
            itemName: selectedSourceItem.name,
            sku: selectedSourceItem.sku || '',
            batchNumber: selectedSourceItem.batchNumber || '',
            quantity: qty,
            unit: selectedSourceItem.unit || 'units'
          }
        ]
      };
    });
    setPickerItemId('');
    setPickerQty(1);
  };

  const handleRemoveTransferItem = (inventoryItemId: string) => {
    setTransferForm(prev => ({
      ...prev,
      items: prev.items.filter(i => i.inventoryItemId !== inventoryItemId)
    }));
  };

  const handleCreateTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferForm.fromBranchId || !transferForm.toBranchId) {
      showNotice('error', 'Select both source and destination branches');
      return;
    }
    if (transferForm.fromBranchId === transferForm.toBranchId) {
      showNotice('error', 'Source and destination branches must be different');
      return;
    }
    if (transferForm.items.length === 0) {
      showNotice('error', 'Add at least one inventory item to transfer');
      return;
    }

    setIsSubmittingTransfer(true);
    try {
      await apiClient('/api/dental/stock-transfers', {
        method: 'POST',
        body: JSON.stringify({
          fromBranchId: transferForm.fromBranchId,
          toBranchId: transferForm.toBranchId,
          items: transferForm.items,
          notes: transferForm.notes.trim()
        })
      });
      setInspectorMode(null);
      setActiveView('transfers');
      showNotice(
        'success',
        `Transfer requested from ${getBranchName(transferForm.fromBranchId)} to ${getBranchName(transferForm.toBranchId)}`
      );
      await Promise.all([fetchTransfers(), fetchInventory()]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not request stock transfer';
      showNotice('error', msg);
    } finally {
      setIsSubmittingTransfer(false);
    }
  };

  const handleUpdateTransferStatus = async (
    transferId: string,
    status: 'in_transit' | 'received' | 'cancelled'
  ) => {
    setUpdatingTransferId(transferId);
    try {
      await apiClient(`/api/dental/stock-transfers/${transferId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status })
      });
      showNotice('success', `Transfer marked ${formatTransferStatusLabel(status)}`);
      await Promise.all([fetchTransfers(), fetchInventory()]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not update transfer status';
      showNotice('error', msg);
    } finally {
      setUpdatingTransferId(null);
    }
  };

  const handleExportStockCsv = () => {
    if (items.length === 0) return;
    const headers = [
      'Item Name',
      'SKU',
      'Category',
      'Current Stock',
      'Unit',
      'Min Alert Threshold',
      'Cost per Unit (INR)',
      'Sellable at POS',
      'POS Selling Price (INR)',
      'Batch Number',
      'Expiry Date',
      'Supplier',
      'Location'
    ];
    const rows = items.map(item => [
      item.name,
      item.sku || '',
      formatCategoryLabel(item.category),
      item.currentStock,
      item.unit,
      item.minAlertThreshold,
      item.costPerUnit,
      item.isSellable ? 'Yes' : 'No',
      item.isSellable ? item.sellingPrice || 0 : '',
      item.batchNumber || '',
      item.expiryDate ? new Date(item.expiryDate).toISOString().split('T')[0] : '',
      item.supplierName || '',
      item.location || ''
    ]);
    downloadCsvFile(
      `dental_inventory_${activeBranchId}_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
    showNotice('success', `Exported ${items.length} inventory items to CSV`);
  };

  const handleExportTransfersCsv = () => {
    if (transfers.length === 0) return;
    const headers = [
      'Transfer ID',
      'From Branch',
      'To Branch',
      'Status',
      'Items Manifest',
      'Notes',
      'Created At'
    ];
    const rows = transfers.map(tr => [
      tr.transferNumber || tr._id,
      getBranchName(tr.fromBranchId),
      getBranchName(tr.toBranchId),
      formatTransferStatusLabel(tr.status),
      (tr.items || []).map(l => `${l.itemName} x ${l.quantity} ${l.unit || 'units'}`).join('; '),
      tr.notes || '',
      tr.createdAt ? new Date(tr.createdAt).toISOString() : ''
    ]);
    downloadCsvFile(
      `dental_stock_transfers_${activeBranchId}_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
    showNotice('success', `Exported ${transfers.length} stock transfers to CSV`);
  };

  // Metrics
  const [thirtyDaysAheadMs] = useState(() => Date.now() + 30 * 24 * 60 * 60 * 1000);
  const lowStockCount = items.filter(i => i.currentStock <= i.minAlertThreshold).length;
  const expiringSoonCount = items.filter(
    i => i.expiryDate && new Date(i.expiryDate).getTime() <= thirtyDaysAheadMs
  ).length;
  const totalValuation = items.reduce((sum, i) => sum + i.currentStock * i.costPerUnit, 0);

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = { All: items.length };
    for (const item of items) {
      map[item.category] = (map[item.category] || 0) + 1;
    }
    return map;
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const list = items.filter(item => {
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
      if (stockAlertFilter === 'low' && item.currentStock > item.minAlertThreshold) return false;
      if (stockAlertFilter === 'expiring') {
        const expMs = item.expiryDate ? new Date(item.expiryDate).getTime() : Infinity;
        if (!item.expiryDate || expMs > thirtyDaysAheadMs) return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.sku && item.sku.toLowerCase().includes(q)) ||
        (item.supplierName && item.supplierName.toLowerCase().includes(q)) ||
        (item.batchNumber && item.batchNumber.toLowerCase().includes(q)) ||
        (item.location && item.location.toLowerCase().includes(q))
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'stock_asc') return a.currentStock - b.currentStock;
      if (sortBy === 'value_desc')
        return b.currentStock * b.costPerUnit - a.currentStock * a.costPerUnit;
      if (sortBy === 'expiry') {
        const ea = a.expiryDate ? new Date(a.expiryDate).getTime() : Number.MAX_SAFE_INTEGER;
        const eb = b.expiryDate ? new Date(b.expiryDate).getTime() : Number.MAX_SAFE_INTEGER;
        return ea - eb;
      }
      return a.name.localeCompare(b.name);
    });
  }, [items, selectedCategory, stockAlertFilter, searchQuery, sortBy, thirtyDaysAheadMs]);

  const filteredTransfers = useMemo(() => {
    const q = transferSearchQuery.toLowerCase().trim();
    return transfers.filter(tr => {
      if (transferStatusFilter !== 'all' && tr.status !== transferStatusFilter) return false;
      if (!q) return true;
      const itemNames = (tr.items || []).map(l => l.itemName).join(' ').toLowerCase();
      return (
        (tr.transferNumber || '').toLowerCase().includes(q) ||
        getBranchName(tr.fromBranchId).toLowerCase().includes(q) ||
        getBranchName(tr.toBranchId).toLowerCase().includes(q) ||
        (tr.notes || '').toLowerCase().includes(q) ||
        itemNames.includes(q)
      );
    });
  }, [transfers, transferStatusFilter, transferSearchQuery, getBranchName]);

  const filterController = useDentalFilterController(
    'tharo_dental_inventory_rail_open',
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
  const { pagedItems: pagedStockItems, safePage: safeStockPage } = paginateDentalItems(
    filteredItems,
    currentPage,
    dynamicPageSize
  );
  const { pagedItems: pagedTransfers, safePage: safeTransferPage } = paginateDentalItems(
    filteredTransfers,
    currentPage,
    dynamicPageSize
  );

  const activeInventoryFilterCount =
    activeView === 'stock'
      ? (selectedCategory !== 'All' ? 1 : 0) +
        (stockAlertFilter !== 'all' ? 1 : 0) +
        (sortBy !== 'name' ? 1 : 0)
      : transferStatusFilter !== 'all'
      ? 1
      : 0;

  const handleResetInventoryFilters = () => {
    if (activeView === 'stock') {
      setSearchQuery('');
      setSelectedCategory('All');
      setStockAlertFilter('all');
      setSortBy('name');
    } else {
      setTransferSearchQuery('');
      setTransferStatusFilter('all');
    }
    setCurrentPage(1);
  };

  const inputClass = DENTAL_INPUT_CLASS;

  const inspectorTitle =
    inspectorMode === 'transfer'
      ? 'Inter-Branch Stock Transfer'
      : inspectorMode === 'adjust'
      ? `Adjust Batch Stock: ${adjustItem?.name || ''}`
      : editingItem
      ? 'Edit Consumable Item'
      : 'Add New Inventory Item';

  const inspectorSubtitle =
    inspectorMode === 'transfer'
      ? 'Move consumables between clinic branches with dispatch and receipt tracking'
      : inspectorMode === 'adjust'
      ? `Current balance: ${adjustItem?.currentStock ?? 0} ${adjustItem?.unit || 'units'}`
      : 'Track clinical consumables, batches, POS pricing, and restock thresholds';

  const itemFormBlocks: DentalPagedFormBlock[] = [
    {
      id: 'inv-item-name',
      content: (
        <div>
          <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
            Item / Consumable Name *
          </label>
          <input
            type="text"
            required
            value={formData.name}
            onChange={e => setFormData({ ...formData, name: e.target.value })}
            placeholder="e.g. Filtek Z350 XT Composite Syringe"
            className={inputClass}
          />
        </div>
      )
    },
    {
      id: 'inv-item-cat-sku',
      content: (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
              Category *
            </label>
            <DentalSelect
              value={formData.category}
              required
              onChange={val =>
                setFormData({
                  ...formData,
                  category: val as DentalInventoryItem['category']
                })
              }
              searchable={false}
              ariaLabel="Inventory category"
              className="w-full"
              options={INVENTORY_CATEGORIES.filter(c => c !== 'All').map(c => ({
                value: c,
                label: formatCategoryLabel(c)
              }))}
            />
          </div>

          <div>
            <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
              SKU / Product Code
            </label>
            <input
              type="text"
              value={formData.sku}
              onChange={e => setFormData({ ...formData, sku: e.target.value })}
              placeholder="e.g. 3M-FLT-A2"
              className={`${inputClass} tabular-nums`}
            />
          </div>
        </div>
      )
    },
    {
      id: 'inv-item-stock',
      content: (
        <div className="grid grid-cols-3 gap-2.5">
          <div>
            <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
              Current Stock *
            </label>
            <input
              type="number"
              required
              min={0}
              value={formData.currentStock}
              onChange={e => setFormData({ ...formData, currentStock: Number(e.target.value) })}
              className={`${inputClass} tabular-nums`}
            />
          </div>

          <div>
            <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
              Alert Level
            </label>
            <input
              type="number"
              min={0}
              value={formData.minAlertThreshold}
              onChange={e =>
                setFormData({ ...formData, minAlertThreshold: Number(e.target.value) })
              }
              className={`${inputClass} tabular-nums`}
            />
          </div>

          <div>
            <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
              Unit Type
            </label>
            <input
              type="text"
              value={formData.unit}
              onChange={e => setFormData({ ...formData, unit: e.target.value })}
              placeholder="boxes / vials"
              className={inputClass}
            />
          </div>
        </div>
      )
    },
    {
      id: 'inv-item-cost-exp',
      content: (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
              Cost per Unit (₹) *
            </label>
            <input
              type="number"
              required
              min={0}
              value={formData.costPerUnit}
              onChange={e => setFormData({ ...formData, costPerUnit: Number(e.target.value) })}
              className={`${inputClass} tabular-nums`}
            />
          </div>

          <div>
            <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
              Expiry Date
            </label>
            <DentalDatePicker
              value={formData.expiryDate}
              onChange={e => setFormData({ ...formData, expiryDate: e.target.value })}
              className={`${inputClass} tabular-nums`}
            />
          </div>
        </div>
      )
    },
    {
      id: 'inv-item-batch-vendor',
      content: (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
              Batch Number
            </label>
            <input
              type="text"
              value={formData.batchNumber}
              onChange={e => setFormData({ ...formData, batchNumber: e.target.value })}
              placeholder="e.g. BATCH-2026-08"
              className={`${inputClass} tabular-nums`}
            />
          </div>

          <div>
            <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
              Supplier / Vendor
            </label>
            <input
              type="text"
              value={formData.supplierName}
              onChange={e => setFormData({ ...formData, supplierName: e.target.value })}
              placeholder="e.g. 3M Healthcare"
              className={inputClass}
            />
          </div>
        </div>
      )
    },
    {
      id: 'inv-item-pos',
      content: (
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 space-y-2.5">
          <div
            onClick={() => {
              const checked = !formData.isSellable;
              setFormData({
                ...formData,
                isSellable: checked,
                sellingPrice:
                  checked && formData.sellingPrice <= 0
                    ? formData.costPerUnit
                    : formData.sellingPrice
              });
            }}
            className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer select-none"
          >
            <span>Sellable at POS (Retail / Pharmacy)</span>
            <TahoeSwitch
              checked={formData.isSellable}
              onChange={(checked) =>
                setFormData({
                  ...formData,
                  isSellable: checked,
                  sellingPrice:
                    checked && formData.sellingPrice <= 0
                      ? formData.costPerUnit
                      : formData.sellingPrice
                })
              }
              label="Sellable at POS (Retail / Pharmacy)"
              size="mini"
            />
          </div>

          {formData.isSellable && (
            <div>
              <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                POS Selling Price (₹)
              </label>
              <input
                type="number"
                min={0}
                value={formData.sellingPrice}
                onChange={e =>
                  setFormData({
                    ...formData,
                    sellingPrice: Math.max(0, Number(e.target.value) || 0)
                  })
                }
                className={`${inputClass} tabular-nums`}
              />
            </div>
          )}
        </div>
      )
    },
    {
      id: 'inv-item-location',
      content: (
        <div>
          <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
            Cabinet / Storage Location
          </label>
          <input
            type="text"
            value={formData.location}
            onChange={e => setFormData({ ...formData, location: e.target.value })}
            placeholder="e.g. Operatory 1 Cabinet B"
            className={inputClass}
          />
        </div>
      )
    }
  ];

  const adjustFormBlocks: DentalPagedFormBlock[] = adjustItem
    ? [
        {
          id: 'inv-adj-summary',
          content: (
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 flex items-center justify-between text-xs">
              <div>
                <div className="font-semibold text-slate-900 dark:text-zinc-100">
                  {adjustItem.name}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                  {adjustItem.sku || formatCategoryLabel(adjustItem.category)}
                </div>
              </div>
              <div className="text-right tabular-nums">
                <div className="font-semibold text-slate-900 dark:text-zinc-100">
                  {adjustItem.currentStock} {adjustItem.unit}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">On Hand</div>
              </div>
            </div>
          )
        },
        {
          id: 'inv-adj-direction',
          content: (
            <div>
              <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1.5">
                Adjustment Action
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAdjustDirection('add')}
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition ${
                    adjustDirection === 'add'
                      ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/30 text-teal-700 dark:text-teal-300'
                      : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-300'
                  }`}
                >
                  Restock (+ Add)
                </button>
                <button
                  type="button"
                  onClick={() => setAdjustDirection('deduct')}
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition ${
                    adjustDirection === 'deduct'
                      ? 'border-rose-600 bg-rose-50/70 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300'
                      : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-300'
                  }`}
                >
                  Consume / Write-Off (- Deduct)
                </button>
              </div>
            </div>
          )
        },
        {
          id: 'inv-adj-qty',
          content: (
            <div>
              <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                Quantity ({adjustItem.unit}) *
              </label>
              <input
                type="number"
                required
                min={1}
                max={adjustDirection === 'deduct' ? adjustItem.currentStock : undefined}
                value={adjustAmount}
                onChange={e => setAdjustAmount(Math.max(1, Number(e.target.value) || 1))}
                className={`${inputClass} tabular-nums`}
              />
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1 tabular-nums">
                Projected balance:{' '}
                <strong className="text-slate-800 dark:text-zinc-200">
                  {Math.max(
                    0,
                    adjustItem.currentStock +
                      (adjustDirection === 'add' ? adjustAmount : -adjustAmount)
                  )}{' '}
                  {adjustItem.unit}
                </strong>
              </div>
            </div>
          )
        },
        {
          id: 'inv-adj-batch-exp',
          content: (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                  Batch Number
                </label>
                <input
                  type="text"
                  value={adjustBatchNumber}
                  onChange={e => setAdjustBatchNumber(e.target.value)}
                  placeholder="e.g. BATCH-2026-11"
                  className={`${inputClass} tabular-nums`}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                  Expiry Date
                </label>
                <DentalDatePicker
                  value={adjustExpiryDate}
                  onChange={e => setAdjustExpiryDate(e.target.value)}
                  className={`${inputClass} tabular-nums`}
                />
              </div>
            </div>
          )
        }
      ]
    : [];

  const transferFormBlocks: DentalPagedFormBlock[] = [
    {
      id: 'inv-tr-branches',
      content: (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
          <div className="flex flex-col justify-end">
            <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
              Source Branch *
            </label>
            <DentalSelect
              value={transferForm.fromBranchId}
              required
              ariaLabel="Source branch"
              onChange={nextFromBranch => {
                setTransferForm({
                  ...transferForm,
                  fromBranchId: nextFromBranch,
                  items: []
                });
                setPickerItemId('');
                setPickerQty(1);
                fetchSourceBranchInventory(nextFromBranch);
              }}
              searchable={availableBranches.length > 5}
              placeholder="Select source branch"
              className="w-full"
              options={availableBranches.map((b: InventoryBranchOption) => {
                const id = getBranchId(b);
                return { value: id, label: b.name || id };
              })}
            />
          </div>

          <div className="flex flex-col justify-end">
            <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
              Destination Branch *
            </label>
            <DentalSelect
              value={transferForm.toBranchId}
              required
              ariaLabel="Destination branch"
              onChange={val => setTransferForm({ ...transferForm, toBranchId: val })}
              searchable={availableBranches.length > 5}
              placeholder="Select destination branch"
              className="w-full"
              options={availableBranches.map((b: InventoryBranchOption) => {
                const id = getBranchId(b);
                return { value: id, label: b.name || id };
              })}
            />
          </div>
        </div>
      )
    },
    {
      id: 'inv-tr-picker-controls',
      content: (
        <div className="p-3.5 rounded-2xl bg-slate-50/90 dark:bg-[#121216] border border-slate-200/80 dark:border-white/[0.08] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-800 dark:text-zinc-100">
              Source Stock Items ({getBranchName(transferForm.fromBranchId)})
            </span>
            <span className="text-[11px] tabular-nums text-slate-500 dark:text-zinc-400">
              {transferForm.items.length} selected
            </span>
          </div>

          <div className="flex flex-col gap-2">
            <DentalSelect
              value={pickerItemId}
              disabled={loadingSourceItems}
              onChange={val => {
                setPickerItemId(val);
                setPickerQty(1);
              }}
              searchable
              searchPlaceholder="Search consumable or SKU"
              placeholder={
                loadingSourceItems
                  ? 'Loading source branch inventory...'
                  : sourceBranchItems.length === 0
                  ? 'No items found in source branch'
                  : 'Select stock consumable'
              }
              emptyText="No consumables available"
              className="w-full"
              triggerClassName="bg-white dark:bg-[#24242B]"
              options={sourceBranchItems.map(item => ({
                value: item._id,
                label: item.name,
                sublabel: `${item.currentStock} ${item.unit}`,
                disabled: item.currentStock <= 0
              }))}
            />

            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={selectedSourceRemaining > 0 ? selectedSourceRemaining : 1}
                value={pickerQty}
                onChange={e => {
                  const rawVal = Math.max(1, Math.floor(Number(e.target.value) || 1));
                  setPickerQty(
                    selectedSourceRemaining > 0 ? Math.min(selectedSourceRemaining, rawVal) : rawVal
                  );
                }}
                className="w-24 px-2.5 py-2 rounded-xl border border-slate-200/90 dark:border-white/12 bg-white dark:bg-[#24242B] text-xs tabular-nums text-slate-900 dark:text-zinc-100 focus:outline-none transition-[border-color,box-shadow]"
                title="Quantity to transfer"
              />
              <button
                type="button"
                onClick={handleAddTransferItem}
                disabled={!pickerItemId || selectedSourceRemaining <= 0}
                className="flex-1 px-3 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-40 text-white text-xs font-semibold transition cursor-pointer"
              >
                Add Item
              </button>
            </div>
            {selectedSourceItem && (
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                Available to transfer: {selectedSourceRemaining} {selectedSourceItem.unit}
              </div>
            )}
          </div>
        </div>
      )
    },
    ...(transferForm.items.length > 0
      ? [
          {
            id: 'inv-tr-selected-items',
            content: (
              <div className="space-y-1.5">
                {transferForm.items.map(line => (
                  <div
                    key={line.inventoryItemId}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50/90 dark:bg-[#1C1C22] border border-slate-200/70 dark:border-white/[0.08]"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-800 dark:text-zinc-100 truncate">
                        {line.itemName}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                        {line.sku ? `${line.sku} · ` : ''}
                        {line.quantity} {line.unit}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveTransferItem(line.inventoryItemId)}
                      className="p-1 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )
          }
        ]
      : []),
    {
      id: 'inv-tr-notes',
      content: (
        <div>
          <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
            Transfer Notes
          </label>
          <textarea
            rows={2}
            value={transferForm.notes}
            onChange={e => setTransferForm({ ...transferForm, notes: e.target.value })}
            placeholder="Courier details, urgent operatory request, or cold-chain notes"
            className={`${inputClass} resize-none`}
          />
        </div>
      )
    }
  ];

  return (
    <MotionConfig reducedMotion="user">
      <div className="@container w-full min-w-0 flex-1 min-h-0 flex flex-col gap-3.5">
        {/* Inline Notice Banner */}
        <AnimatePresence>
          {notice && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className={`shrink-0 px-4 py-2.5 rounded-2xl border text-xs font-medium flex items-center justify-between gap-2 ${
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

        {/* Collapsible Metrics Row */}
        <DentalKpiStrip visible={showKpiWidgets} columns={4}>
          <DentalKpiCard
            label="Total Inventory SKUs"
            value={items.length}
            subtext={getBranchName(activeBranchId)}
            onClick={() => {
              setActiveView('stock');
              setStockAlertFilter('all');
              setCurrentPage(1);
            }}
            isActive={false}
          />
          <DentalKpiCard
            label="Low Stock Alerts"
            value={lowStockCount}
            icon={<AlertTriangle className="w-4 h-4 text-amber-500" />}
            labelClassName="text-amber-600 dark:text-amber-400"
            valueClassName="text-amber-600 dark:text-amber-400"
            subtext="At or below alert threshold"
            onClick={() => {
              setActiveView('stock');
              setStockAlertFilter(prev => (prev === 'low' ? 'all' : 'low'));
              setCurrentPage(1);
            }}
            isActive={activeView === 'stock' && stockAlertFilter === 'low'}
          />
          <DentalKpiCard
            label="Expiring within 30 Days"
            value={expiringSoonCount}
            icon={<Clock className="w-4 h-4 text-rose-500" />}
            labelClassName="text-rose-600 dark:text-rose-400"
            valueClassName="text-rose-600 dark:text-rose-400"
            subtext="Click to inspect expiring batches"
            onClick={() => {
              setActiveView('stock');
              setStockAlertFilter(prev => (prev === 'expiring' ? 'all' : 'expiring'));
              setCurrentPage(1);
            }}
            isActive={activeView === 'stock' && stockAlertFilter === 'expiring'}
          />
          <DentalKpiCard
            label="Total Stock Valuation"
            value={`₹${totalValuation.toLocaleString('en-IN')}`}
            labelClassName="text-teal-700 dark:text-teal-400"
            valueClassName="text-teal-700 dark:text-teal-300"
            subtext="On-hand inventory cost"
            onClick={() => {
              setActiveView('stock');
              setSortBy('value_desc');
              setCurrentPage(1);
            }}
          />
        </DentalKpiStrip>

        {/* Split Workspace: Adaptive Filter Rail + Inventory Table/Grid + Right Split Inspector */}
        <div className="relative flex items-stretch flex-1 min-h-0 min-w-0">
          <DentalAdaptiveFilterDrawer
            mode={filterController.mode}
            isDockedOpen={filterController.isDockedOpen}
            isOverlayOpen={filterController.isOverlayOpen}
            onCloseOverlay={filterController.closeOverlay}
            ariaLabel="Inventory filters"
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
              {activeView === 'stock' ? (
                <>
                  <DentalToolbarSearch
                    value={searchQuery}
                    onChange={val => {
                      setSearchQuery(val);
                      setCurrentPage(1);
                    }}
                    placeholder="Search item, SKU, batch..."
                  />

                  <DentalFilterDisclosureSection
                    title="Category"
                    isOpen={openFilterSections.category}
                    onToggle={() =>
                      setOpenFilterSections(prev => ({ ...prev, category: !prev.category }))
                    }
                    summary={formatCategoryLabel(selectedCategory)}
                    headerAction={
                      activeInventoryFilterCount > 0 ? (
                        <button
                          type="button"
                          onClick={handleResetInventoryFilters}
                          className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                        >
                          Reset
                        </button>
                      ) : undefined
                    }
                  >
                    {INVENTORY_CATEGORIES.map(cat => {
                      const active = selectedCategory === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => {
                            setSelectedCategory(cat);
                            setCurrentPage(1);
                          }}
                          className={`w-full px-2.5 py-1.5 rounded-xl text-xs font-medium flex items-center justify-between transition cursor-pointer ${
                            active
                              ? 'bg-white dark:bg-[#24242B] text-teal-700 dark:text-teal-300 font-semibold shadow-2xs'
                              : 'text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                          }`}
                        >
                          <span className="truncate">{formatCategoryLabel(cat)}</span>
                          <span className="text-[11px] text-slate-400 dark:text-zinc-500 tabular-nums">
                            {categoryCounts[cat] || 0}
                          </span>
                        </button>
                      );
                    })}
                  </DentalFilterDisclosureSection>

                  <DentalFilterDisclosureSection
                    title="Stock Status"
                    isOpen={openFilterSections.stockStatus}
                    onToggle={() =>
                      setOpenFilterSections(prev => ({ ...prev, stockStatus: !prev.stockStatus }))
                    }
                    summary={
                      stockAlertFilter === 'low'
                        ? 'Low Stock'
                        : stockAlertFilter === 'expiring'
                        ? 'Expiring <30d'
                        : 'All Stock'
                    }
                  >
                    {(
                      [
                        { id: 'all', label: 'All Items', count: items.length },
                        { id: 'low', label: 'Low Stock', count: lowStockCount },
                        { id: 'expiring', label: 'Expiring within 30d', count: expiringSoonCount }
                      ] as const
                    ).map(opt => {
                      const active = stockAlertFilter === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setStockAlertFilter(opt.id);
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

                  <DentalFilterDisclosureSection
                    title="Sort"
                    isOpen={openFilterSections.sort}
                    onToggle={() => setOpenFilterSections(prev => ({ ...prev, sort: !prev.sort }))}
                    summary={
                      sortBy === 'stock_asc'
                        ? 'Lowest Stock'
                        : sortBy === 'value_desc'
                        ? 'Highest Value'
                        : sortBy === 'expiry'
                        ? 'Earliest Expiry'
                        : 'Name (A-Z)'
                    }
                  >
                    {(
                      [
                        { id: 'name', label: 'Name (A-Z)' },
                        { id: 'stock_asc', label: 'Lowest Stock First' },
                        { id: 'value_desc', label: 'Highest Valuation' },
                        { id: 'expiry', label: 'Earliest Expiry' }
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
                </>
              ) : (
                <>
                  <DentalToolbarSearch
                    value={transferSearchQuery}
                    onChange={val => {
                      setTransferSearchQuery(val);
                      setCurrentPage(1);
                    }}
                    placeholder="Search branch or manifest..."
                  />

                  <DentalFilterDisclosureSection
                    title="Transfer Status"
                    isOpen={openFilterSections.transferStatus}
                    onToggle={() =>
                      setOpenFilterSections(prev => ({
                        ...prev,
                        transferStatus: !prev.transferStatus
                      }))
                    }
                    summary={
                      transferStatusFilter === 'all'
                        ? 'All Transfers'
                        : formatTransferStatusLabel(transferStatusFilter)
                    }
                    headerAction={
                      activeInventoryFilterCount > 0 ? (
                        <button
                          type="button"
                          onClick={handleResetInventoryFilters}
                          className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                        >
                          Reset
                        </button>
                      ) : undefined
                    }
                  >
                    {(
                      [
                        { id: 'all', label: 'All Transfers', count: transfers.length },
                        {
                          id: 'requested',
                          label: 'Requested',
                          count: transfers.filter(t => t.status === 'requested').length
                        },
                        {
                          id: 'in_transit',
                          label: 'In Transit',
                          count: transfers.filter(t => t.status === 'in_transit').length
                        },
                        {
                          id: 'received',
                          label: 'Received',
                          count: transfers.filter(t => t.status === 'received').length
                        },
                        {
                          id: 'cancelled',
                          label: 'Cancelled',
                          count: transfers.filter(t => t.status === 'cancelled').length
                        }
                      ] as const
                    ).map(opt => {
                      const active = transferStatusFilter === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setTransferStatusFilter(opt.id);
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
                </>
              )}
            </div>
          </DentalAdaptiveFilterDrawer>

          {/* Center Main Content */}
          <div className="flex-1 min-w-0 flex flex-col gap-3 min-h-0">
            <DentalToolbarBar className="shrink-0">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                {!filterController.isInlineDocked && (
                  <DentalFiltersToggleButton
                    isOpen={filterController.isFilterVisible}
                    onClick={filterController.toggleFilters}
                    activeCount={activeInventoryFilterCount}
                    compact={filterController.isToolbarCompact}
                  />
                )}

                <DentalSegmentedControl<'stock' | 'transfers'>
                  layoutId="dental-inventory-mode"
                  ariaLabel="Inventory view mode"
                  equalWidth={false}
                  value={activeView}
                  onChange={next => {
                    setActiveView(next);
                    setCurrentPage(1);
                  }}
                  options={[
                    { value: 'stock', label: 'Stock' },
                    { value: 'transfers', label: 'Transfers' }
                  ]}
                />

                {!filterController.isFilterVisible && (
                  <DentalToolbarSearch
                    compact={filterController.isToolbarCompact}
                    value={activeView === 'stock' ? searchQuery : transferSearchQuery}
                    onChange={val => {
                      if (activeView === 'stock') setSearchQuery(val);
                      else setTransferSearchQuery(val);
                      setCurrentPage(1);
                    }}
                    placeholder={activeView === 'stock' ? 'Search stock...' : 'Search transfers...'}
                    className="w-36 @[640px]:w-44"
                  />
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <DentalListPagination
                  totalItems={
                    activeView === 'stock' ? filteredItems.length : filteredTransfers.length
                  }
                  currentPage={activeView === 'stock' ? safeStockPage : safeTransferPage}
                  pageSize={dynamicPageSize}
                  onPageChange={setCurrentPage}
                />

                <DentalToolbarOverflowMenu
                  items={[
                    {
                      id: 'refresh-dental-inventory',
                      label: activeView === 'stock' ? 'Refresh Stock' : 'Refresh Transfers',
                      title: 'Refresh',
                      icon: (
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${loading || loadingTransfers ? 'animate-spin' : ''}`}
                        />
                      ),
                      onClick: () => {
                        if (activeView === 'stock') fetchInventory();
                        else fetchTransfers();
                      },
                    },
                    {
                      id: 'export-stock-csv',
                      label: 'Export CSV',
                      title: 'Export CSV',
                      icon: <Download className="w-3.5 h-3.5" />,
                      disabled: items.length === 0,
                      hidden: activeView !== 'stock',
                      onClick: handleExportStockCsv,
                    },
                    {
                      id: 'import-stock-csv',
                      label: 'Import CSV',
                      title: 'Import CSV',
                      icon: <Upload className="w-3.5 h-3.5" />,
                      hidden: activeView !== 'stock',
                      onClick: () => setIsImportModalOpen(true),
                    },
                    {
                      id: 'export-transfers-csv',
                      label: 'Export Transfers CSV',
                      title: 'Export Transfers CSV',
                      icon: <Download className="w-3.5 h-3.5" />,
                      disabled: transfers.length === 0,
                      hidden: activeView === 'stock',
                      onClick: handleExportTransfersCsv,
                    },
                  ]}
                  viewToggle={{
                    layoutId: 'dental-inventory-view-mode',
                    ariaLabel: 'Inventory view mode',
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

                {activeView === 'stock' ? (
                  <DentalToolbarPrimaryButton
                    icon={<Plus className="w-3.5 h-3.5" />}
                    label="Add Stock Item"
                    compact={filterController.isToolbarCompact}
                    onClick={handleOpenAddInspector}
                  />
                ) : (
                  <DentalToolbarPrimaryButton
                    icon={<Truck className="w-3.5 h-3.5" />}
                    label="Request Transfer"
                    compact={filterController.isToolbarCompact}
                    onClick={handleOpenTransferInspector}
                  />
                )}
              </div>
            </DentalToolbarBar>

            {/* Scrollable Body */}
            <div className="flex-1 min-h-0 overflow-y-auto pr-0.5">
              {/* View 1: Stock Inventory (Grid or Table + Mobile) */}
              {activeView === 'stock' &&
                (viewMode === 'grid' ? (
                  loading ? (
                    <div className="grid grid-cols-1 @[520px]:grid-cols-2 @[860px]:grid-cols-3 gap-3 pb-2">
                      {Array.from({ length: 6 }).map((_, i) => (
                        <div
                          key={i}
                          className="p-4 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] space-y-2.5 animate-pulse"
                        >
                          <div className="h-4 bg-slate-200 dark:bg-[#24242B] rounded w-2/3" />
                          <div className="h-3 bg-slate-100 dark:bg-[#24242B] rounded w-1/2" />
                          <div className="h-7 bg-slate-100 dark:bg-[#24242B] rounded w-full" />
                        </div>
                      ))}
                    </div>
                  ) : pagedStockItems.length === 0 ? (
                    <div className="p-10 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] text-center text-xs text-slate-500 dark:text-zinc-400">
                      No inventory records found for {getBranchName(activeBranchId)}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 @[520px]:grid-cols-2 @[860px]:grid-cols-3 gap-3 pb-2">
                      {pagedStockItems.map(item => {
                        const isLow = item.currentStock <= item.minAlertThreshold;
                        const isExpSoon = Boolean(
                          item.expiryDate &&
                            new Date(item.expiryDate).getTime() <= thirtyDaysAheadMs
                        );
                        const isRowSelected =
                          (inspectorMode === 'item' && editingItem?._id === item._id) ||
                          (inspectorMode === 'adjust' && adjustItem?._id === item._id);
                        const expiryLabel = item.expiryDate
                          ? new Date(item.expiryDate).toLocaleDateString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric'
                            })
                          : '';

                        return (
                          <div
                            key={item._id}
                            onClick={() => handleOpenEditInspector(item)}
                            className={`p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border transition cursor-pointer flex flex-col justify-between gap-2.5 shadow-2xs ${
                              isRowSelected
                                ? 'border-teal-600 dark:border-teal-500 ring-1 ring-teal-500/20'
                                : 'border-slate-200/80 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/20'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-semibold text-xs text-slate-900 dark:text-zinc-100 truncate">
                                    {item.name}
                                  </span>
                                  {isLow && (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400 shrink-0">
                                      <AlertTriangle className="w-3 h-3" />
                                      <span>Low Stock</span>
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate tabular-nums">
                                  {[formatCategoryLabel(item.category), item.sku, item.supplierName]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </div>
                              </div>

                              <div onClick={e => e.stopPropagation()} className="shrink-0">
                                <DentalActionMenu
                                  ariaLabel={`Actions for ${item.name}`}
                                  items={[
                                    {
                                      id: 'edit',
                                      label: 'Edit Item',
                                      icon: <Edit2 className="w-3.5 h-3.5" />,
                                      onClick: () => handleOpenEditInspector(item)
                                    },
                                    {
                                      id: 'adjust',
                                      label: 'Adjust Batch Stock',
                                      icon: <SlidersHorizontal className="w-3.5 h-3.5" />,
                                      onClick: () => handleOpenAdjustInspector(item)
                                    },
                                    {
                                      id: 'delete',
                                      label: 'Delete Item',
                                      icon: <Trash2 className="w-3.5 h-3.5" />,
                                      variant: 'danger',
                                      requireConfirm: true,
                                      confirmLabel: 'Confirm Delete',
                                      onClick: () => handleDeleteItem(item)
                                    }
                                  ]}
                                />
                              </div>
                            </div>

                            <div
                              className="flex items-center justify-between gap-2 pt-1"
                              onClick={e => e.stopPropagation()}
                            >
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleQuickStockAdjust(item, -1)}
                                  className="text-slate-400 hover:text-slate-700 dark:hover:text-zinc-100 transition cursor-pointer"
                                  aria-label={`Decrease stock for ${item.name}`}
                                >
                                  <MinusCircle className="w-4 h-4" />
                                </button>
                                <span
                                  className={`tabular-nums font-semibold text-xs ${
                                    isLow
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : 'text-slate-900 dark:text-zinc-100'
                                  }`}
                                >
                                  {item.currentStock} {item.unit}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleQuickStockAdjust(item, 1)}
                                  className="text-teal-600 dark:text-teal-400 hover:text-teal-700 transition cursor-pointer"
                                  aria-label={`Increase stock for ${item.name}`}
                                >
                                  <PlusCircle className="w-4 h-4" />
                                </button>
                              </div>

                              <div className="text-right tabular-nums">
                                <span className="font-semibold text-xs text-slate-900 dark:text-zinc-100">
                                  ₹{item.costPerUnit.toLocaleString('en-IN')}
                                </span>
                                {item.isSellable && item.sellingPrice !== undefined && (
                                  <span className="ml-2 text-[11px] font-medium text-teal-600 dark:text-teal-400">
                                    POS ₹{Number(item.sellingPrice).toLocaleString('en-IN')}
                                  </span>
                                )}
                              </div>
                            </div>

                            {(item.batchNumber || expiryLabel || item.location || isExpSoon) && (
                              <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums pt-1 border-t border-slate-100 dark:border-white/[0.06]">
                                <span className="truncate">
                                  {[
                                    item.batchNumber ? `Batch ${item.batchNumber}` : '',
                                    expiryLabel ? `Exp ${expiryLabel}` : ''
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                  {isExpSoon && (
                                    <span className="text-amber-600 dark:text-amber-400 font-medium ml-1.5">
                                      Expiring soon
                                    </span>
                                  )}
                                </span>
                                {item.location && (
                                  <span className="inline-flex items-center gap-1 truncate">
                                    <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                                    <span className="truncate">{item.location}</span>
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )
                ) : (
                  <>
                    <div className="hidden @[560px]:block bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/[0.08] overflow-hidden">
                      <div className="overflow-x-auto scrollbar-none">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 dark:bg-[#24242B] border-b border-slate-100 dark:border-white/[0.06] text-slate-500 dark:text-zinc-400 text-xs font-semibold">
                            <tr>
                              <th className="py-3 px-3 @[840px]:px-4 font-semibold">Item &amp; SKU</th>
                              <th className="hidden @[840px]:table-cell py-3 px-3 @[1020px]:px-4 font-semibold">
                                Category
                              </th>
                              <th className="py-3 px-3 @[840px]:px-4 font-semibold">
                                Current Stock
                              </th>
                              <th className="py-3 px-3 @[840px]:px-4 font-semibold">
                                Unit Cost &amp; POS
                              </th>
                              <th className="hidden @[920px]:table-cell py-3 px-3 @[1020px]:px-4 font-semibold">
                                Batch &amp; Expiry
                              </th>
                              <th className="hidden @[1020px]:table-cell py-3 px-4 font-semibold">
                                Storage Location
                              </th>
                              <th className="py-3 pr-4 pl-2 text-right font-semibold">
                                Actions
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] text-slate-700 dark:text-zinc-300">
                            {loading ? (
                              Array.from({ length: 4 }).map((_, i) => (
                                <tr key={i} className="animate-pulse">
                                  <td className="py-3 px-3 @[840px]:px-4">
                                    <div className="h-3.5 bg-slate-200 dark:bg-[#24242B] rounded w-36 mb-1" />
                                    <div className="h-2.5 bg-slate-100 dark:bg-[#24242B] rounded w-24" />
                                  </td>
                                  <td className="hidden @[840px]:table-cell py-3 px-3 @[1020px]:px-4">
                                    <div className="h-4 bg-slate-200 dark:bg-[#24242B] rounded w-20" />
                                  </td>
                                  <td className="py-3 px-3 @[840px]:px-4">
                                    <div className="h-4 bg-slate-200 dark:bg-[#24242B] rounded w-16" />
                                  </td>
                                  <td className="py-3 px-3 @[840px]:px-4">
                                    <div className="h-3.5 bg-slate-200 dark:bg-[#24242B] rounded w-14" />
                                  </td>
                                  <td className="hidden @[920px]:table-cell py-3 px-3 @[1020px]:px-4">
                                    <div className="h-3 bg-slate-200 dark:bg-[#24242B] rounded w-20" />
                                  </td>
                                  <td className="hidden @[1020px]:table-cell py-3 px-4">
                                    <div className="h-3 bg-slate-200 dark:bg-[#24242B] rounded w-28" />
                                  </td>
                                  <td className="py-3 pr-4 pl-2 text-right">
                                    <div className="h-6 bg-slate-200 dark:bg-[#24242B] rounded w-8 ml-auto" />
                                  </td>
                                </tr>
                              ))
                            ) : pagedStockItems.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={7}
                                  className="py-10 text-center text-slate-500 dark:text-zinc-400"
                                >
                                  No inventory records found for {getBranchName(activeBranchId)}
                                </td>
                              </tr>
                            ) : (
                              pagedStockItems.map(item => {
                                const isLow = item.currentStock <= item.minAlertThreshold;
                                const isExpSoon = Boolean(
                                  item.expiryDate &&
                                    new Date(item.expiryDate).getTime() <= thirtyDaysAheadMs
                                );
                                const isRowSelected =
                                  (inspectorMode === 'item' && editingItem?._id === item._id) ||
                                  (inspectorMode === 'adjust' && adjustItem?._id === item._id);
                                const expiryLabel = item.expiryDate
                                  ? new Date(item.expiryDate).toLocaleDateString('en-IN', {
                                      day: '2-digit',
                                      month: 'short',
                                      year: 'numeric'
                                    })
                                  : '';

                                return (
                                  <tr
                                    key={item._id}
                                    className={`transition ${
                                      isRowSelected
                                        ? 'bg-teal-50/50 dark:bg-teal-950/20'
                                        : 'hover:bg-slate-50/60 dark:hover:bg-[#24242B]/60'
                                    }`}
                                  >
                                    <td className="py-3 px-3 @[840px]:px-4 min-w-0">
                                      <div className="font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-2 flex-wrap">
                                        <span className="break-words leading-snug">{item.name}</span>
                                        {isLow && (
                                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400 shrink-0">
                                            <AlertTriangle className="w-3 h-3" />
                                            <span>Low Stock</span>
                                          </span>
                                        )}
                                      </div>
                                      {(item.sku || item.supplierName) && (
                                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums break-words leading-snug">
                                          {[item.sku, item.supplierName].filter(Boolean).join(' · ')}
                                        </div>
                                      )}
                                      <div className="@[840px]:hidden text-[11px] text-slate-400 dark:text-zinc-500 mt-0.5 tabular-nums break-words leading-snug">
                                        {[
                                          formatCategoryLabel(item.category),
                                          item.batchNumber ? `Batch ${item.batchNumber}` : '',
                                          expiryLabel ? `Exp ${expiryLabel}` : '',
                                          isExpSoon ? 'Expiring soon' : ''
                                        ]
                                          .filter(Boolean)
                                          .join(' · ')}
                                      </div>
                                      <div className="hidden @[840px]:block @[920px]:hidden text-[11px] text-slate-400 dark:text-zinc-500 mt-0.5 tabular-nums break-words leading-snug">
                                        {[
                                          item.batchNumber ? `Batch ${item.batchNumber}` : '',
                                          expiryLabel ? `Exp ${expiryLabel}` : 'No expiry',
                                          isExpSoon ? 'Expiring soon' : '',
                                          item.location || ''
                                        ]
                                          .filter(Boolean)
                                          .join(' · ')}
                                      </div>
                                      {item.location && (
                                        <div className="hidden @[920px]:block @[1020px]:hidden text-[11px] text-slate-400 dark:text-zinc-500 mt-0.5 break-words leading-snug">
                                          {item.location}
                                        </div>
                                      )}
                                    </td>

                                    <td className="hidden @[840px]:table-cell py-3 px-3 @[1020px]:px-4 text-slate-600 dark:text-zinc-300 break-words leading-snug">
                                      {formatCategoryLabel(item.category)}
                                    </td>

                                    <td className="py-3 px-3 @[840px]:px-4">
                                      <div className="inline-flex flex-wrap items-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => handleQuickStockAdjust(item, -1)}
                                          className="text-slate-400 hover:text-slate-700 dark:hover:text-zinc-100 transition cursor-pointer"
                                          title="Decrement 1"
                                          aria-label={`Decrease stock for ${item.name}`}
                                        >
                                          <MinusCircle className="w-4 h-4" />
                                        </button>

                                        <span
                                          className={`tabular-nums font-semibold text-xs ${
                                            isLow
                                              ? 'text-rose-600 dark:text-rose-400'
                                              : 'text-slate-900 dark:text-zinc-100'
                                          }`}
                                        >
                                          {item.currentStock} {item.unit}
                                        </span>

                                        <button
                                          type="button"
                                          onClick={() => handleQuickStockAdjust(item, 1)}
                                          className="text-teal-600 dark:text-teal-400 hover:text-teal-700 transition cursor-pointer"
                                          title="Restock +1"
                                          aria-label={`Increase stock for ${item.name}`}
                                        >
                                          <PlusCircle className="w-4 h-4" />
                                        </button>
                                      </div>
                                    </td>

                                    <td className="py-3 px-3 @[840px]:px-4 tabular-nums">
                                      <div className="font-semibold text-slate-900 dark:text-zinc-100">
                                        ₹{item.costPerUnit.toLocaleString('en-IN')}
                                      </div>
                                      {item.isSellable && item.sellingPrice !== undefined && (
                                        <div className="text-[11px] font-medium text-teal-600 dark:text-teal-400 mt-0.5">
                                          POS ₹{Number(item.sellingPrice).toLocaleString('en-IN')}
                                        </div>
                                      )}
                                    </td>

                                    <td className="hidden @[920px]:table-cell py-3 px-3 @[1020px]:px-4">
                                      {item.batchNumber && (
                                        <div className="text-[11px] font-medium text-slate-800 dark:text-zinc-200 tabular-nums">
                                          Batch {item.batchNumber}
                                        </div>
                                      )}
                                      <div className="tabular-nums text-[11px] text-slate-600 dark:text-zinc-400">
                                        {expiryLabel || 'No expiry'}
                                      </div>
                                      {isExpSoon && (
                                        <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400 flex items-center gap-1 mt-0.5">
                                          <Clock className="w-3 h-3" />
                                          <span>Expiring soon</span>
                                        </span>
                                      )}
                                    </td>

                                    <td className="hidden @[1020px]:table-cell py-3 px-4 text-slate-500 dark:text-zinc-400">
                                      <div className="flex items-start gap-1 min-w-0">
                                        <MapPin className="w-3 h-3 text-slate-400 shrink-0 mt-0.5" />
                                        <span className="break-words leading-snug min-w-0">
                                          {item.location || 'Not assigned'}
                                        </span>
                                      </div>
                                    </td>

                                    <td className="py-3 pr-4 pl-2 text-right">
                                      <div className="inline-flex flex-wrap justify-end">
                                        <DentalActionMenu
                                          ariaLabel={`Actions for ${item.name}`}
                                          items={[
                                            {
                                              id: 'edit',
                                              label: 'Edit Item',
                                              icon: <Edit2 className="w-3.5 h-3.5" />,
                                              onClick: () => handleOpenEditInspector(item)
                                            },
                                            {
                                              id: 'adjust',
                                              label: 'Adjust Batch Stock',
                                              icon: <SlidersHorizontal className="w-3.5 h-3.5" />,
                                              onClick: () => handleOpenAdjustInspector(item)
                                            },
                                            {
                                              id: 'delete',
                                              label: 'Delete Item',
                                              icon: <Trash2 className="w-3.5 h-3.5" />,
                                              variant: 'danger',
                                              requireConfirm: true,
                                              confirmLabel: 'Confirm Delete',
                                              onClick: () => handleDeleteItem(item)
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

                    {/* Mobile Stock Cards */}
                    <div className="@[560px]:hidden space-y-2.5">
                      {loading ? (
                        Array.from({ length: 3 }).map((_, i) => (
                          <div
                            key={i}
                            className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] space-y-2.5 animate-pulse"
                          >
                            <div className="h-3.5 bg-slate-200 dark:bg-[#24242B] rounded w-2/3" />
                            <div className="h-3 bg-slate-100 dark:bg-[#24242B] rounded w-1/2" />
                            <div className="h-6 bg-slate-100 dark:bg-[#24242B] rounded w-full" />
                          </div>
                        ))
                      ) : pagedStockItems.length === 0 ? (
                        <div className="p-8 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] text-center text-xs text-slate-500 dark:text-zinc-400">
                          No inventory records found for {getBranchName(activeBranchId)}
                        </div>
                      ) : (
                        pagedStockItems.map(item => {
                          const isLow = item.currentStock <= item.minAlertThreshold;
                          const isExpSoon = Boolean(
                            item.expiryDate &&
                              new Date(item.expiryDate).getTime() <= thirtyDaysAheadMs
                          );
                          const isRowSelected =
                            (inspectorMode === 'item' && editingItem?._id === item._id) ||
                            (inspectorMode === 'adjust' && adjustItem?._id === item._id);
                          const expiryLabel = item.expiryDate
                            ? new Date(item.expiryDate).toLocaleDateString('en-IN', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric'
                              })
                            : '';

                          return (
                            <div
                              key={item._id}
                              className={`p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border space-y-2.5 ${
                                isRowSelected
                                  ? 'border-slate-400 dark:border-white/30 bg-slate-50/70 dark:bg-white/[0.04]'
                                  : 'border-slate-200/80 dark:border-white/[0.08]'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-semibold text-xs text-slate-900 dark:text-zinc-100">
                                      {item.name}
                                    </span>
                                    {isLow && (
                                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                                        <AlertTriangle className="w-3 h-3" />
                                        <span>Low Stock</span>
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate tabular-nums">
                                    {[formatCategoryLabel(item.category), item.sku, item.supplierName]
                                      .filter(Boolean)
                                      .join(' · ')}
                                  </div>
                                </div>

                                <DentalActionMenu
                                  ariaLabel={`Actions for ${item.name}`}
                                  items={[
                                    {
                                      id: 'edit',
                                      label: 'Edit Item',
                                      icon: <Edit2 className="w-3.5 h-3.5" />,
                                      onClick: () => handleOpenEditInspector(item)
                                    },
                                    {
                                      id: 'adjust',
                                      label: 'Adjust Batch Stock',
                                      icon: <SlidersHorizontal className="w-3.5 h-3.5" />,
                                      onClick: () => handleOpenAdjustInspector(item)
                                    },
                                    {
                                      id: 'delete',
                                      label: 'Delete Item',
                                      icon: <Trash2 className="w-3.5 h-3.5" />,
                                      variant: 'danger',
                                      requireConfirm: true,
                                      confirmLabel: 'Confirm Delete',
                                      onClick: () => handleDeleteItem(item)
                                    }
                                  ]}
                                />
                              </div>

                              <div className="flex items-center justify-between gap-2 pt-1">
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleQuickStockAdjust(item, -1)}
                                    className="text-slate-400 hover:text-slate-700 dark:hover:text-zinc-100 transition cursor-pointer"
                                    aria-label={`Decrease stock for ${item.name}`}
                                  >
                                    <MinusCircle className="w-4 h-4" />
                                  </button>
                                  <span
                                    className={`tabular-nums font-semibold text-xs ${
                                      isLow
                                        ? 'text-rose-600 dark:text-rose-400'
                                        : 'text-slate-900 dark:text-zinc-100'
                                    }`}
                                  >
                                    {item.currentStock} {item.unit}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleQuickStockAdjust(item, 1)}
                                    className="text-teal-600 dark:text-teal-400 hover:text-teal-700 transition cursor-pointer"
                                    aria-label={`Increase stock for ${item.name}`}
                                  >
                                    <PlusCircle className="w-4 h-4" />
                                  </button>
                                </div>

                                <div className="text-right tabular-nums">
                                  <span className="font-semibold text-xs text-slate-900 dark:text-zinc-100">
                                    ₹{item.costPerUnit.toLocaleString('en-IN')}
                                  </span>
                                  {item.isSellable && item.sellingPrice !== undefined && (
                                    <span className="ml-2 text-[11px] font-medium text-teal-600 dark:text-teal-400">
                                      POS ₹{Number(item.sellingPrice).toLocaleString('en-IN')}
                                    </span>
                                  )}
                                </div>
                              </div>

                              {(item.batchNumber || expiryLabel || item.location || isExpSoon) && (
                                <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums pt-0.5">
                                  <span className="truncate">
                                    {[
                                      item.batchNumber ? `Batch ${item.batchNumber}` : '',
                                      expiryLabel ? `Exp ${expiryLabel}` : ''
                                    ]
                                      .filter(Boolean)
                                      .join(' · ')}
                                    {isExpSoon && (
                                      <span className="text-amber-600 dark:text-amber-400 font-medium ml-1.5">
                                        Expiring soon
                                      </span>
                                    )}
                                  </span>
                                  {item.location && (
                                    <span className="inline-flex items-center gap-1 truncate">
                                      <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                                      <span className="truncate">{item.location}</span>
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </>
                ))}

              {/* View 2: Inter-Branch Stock Transfers */}
              {activeView === 'transfers' &&
                (viewMode === 'grid' ? (
                  loadingTransfers ? (
                    <div className="grid grid-cols-1 @[520px]:grid-cols-2 @[860px]:grid-cols-3 gap-3 pb-2">
                      {Array.from({ length: 4 }).map((_, i) => (
                        <div
                          key={i}
                          className="p-4 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] space-y-2 animate-pulse"
                        >
                          <div className="h-4 bg-slate-200 dark:bg-[#24242B] rounded w-2/3" />
                          <div className="h-3 bg-slate-100 dark:bg-[#24242B] rounded w-1/2" />
                        </div>
                      ))}
                    </div>
                  ) : pagedTransfers.length === 0 ? (
                    <div className="p-10 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] text-center text-xs text-slate-500 dark:text-zinc-400">
                      No inter-branch stock transfers logged for {getBranchName(activeBranchId)}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 @[520px]:grid-cols-2 @[860px]:grid-cols-3 gap-3 pb-2">
                      {pagedTransfers.map(tr => {
                        const isBusy = updatingTransferId === tr._id;
                        const createdLabel = tr.createdAt
                          ? new Date(tr.createdAt).toLocaleDateString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric'
                            })
                          : '';

                        return (
                          <div
                            key={tr._id}
                            className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] flex flex-col justify-between gap-2.5 shadow-2xs"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="font-semibold text-xs text-slate-900 dark:text-zinc-100 flex items-center gap-1.5 flex-wrap">
                                  <span>{getBranchName(tr.fromBranchId)}</span>
                                  <ArrowRight className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                                  <span>{getBranchName(tr.toBranchId)}</span>
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                                  {tr.transferNumber || tr._id.slice(-8)}
                                  {createdLabel ? ` · ${createdLabel}` : ''}
                                </div>
                              </div>
                              <span
                                className={`text-xs font-semibold shrink-0 ${
                                  tr.status === 'received'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : tr.status === 'in_transit'
                                    ? 'text-sky-600 dark:text-sky-400'
                                    : tr.status === 'cancelled'
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-amber-600 dark:text-amber-400'
                                }`}
                              >
                                {formatTransferStatusLabel(tr.status)}
                              </span>
                            </div>

                            <div className="space-y-0.5 text-xs">
                              {(tr.items || []).map((line, idx) => (
                                <div
                                  key={`${tr._id}-${idx}`}
                                  className="text-slate-700 dark:text-zinc-300 truncate"
                                >
                                  <span className="font-medium text-slate-800 dark:text-zinc-100">
                                    {line.itemName}
                                  </span>
                                  <span className="text-slate-500 dark:text-zinc-400 tabular-nums ml-1.5">
                                    × {line.quantity} {line.unit || 'units'}
                                  </span>
                                </div>
                              ))}
                            </div>

                            {tr.notes && (
                              <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                                {tr.notes}
                              </div>
                            )}

                            {tr.status !== 'received' && tr.status !== 'cancelled' && (
                              <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-100 dark:border-white/[0.06]">
                                {(tr.status === 'requested' || tr.status === 'pending') && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleUpdateTransferStatus(tr._id, 'in_transit')}
                                    className={`${DENTAL_ROW_CTA_CLASS} disabled:opacity-50`}
                                  >
                                    <Send className="w-3 h-3 shrink-0" />
                                    <span>Dispatch</span>
                                  </button>
                                )}

                                {tr.status === 'in_transit' && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleUpdateTransferStatus(tr._id, 'received')}
                                    className={`${DENTAL_ROW_CTA_CLASS} disabled:opacity-50`}
                                  >
                                    <PackageCheck className="w-3 h-3 shrink-0" />
                                    <span>Receive</span>
                                  </button>
                                )}

                                <DentalActionMenu
                                  ariaLabel="Transfer actions"
                                  items={[
                                    {
                                      id: 'cancel',
                                      label: 'Cancel Transfer',
                                      icon: <X className="w-3.5 h-3.5" />,
                                      variant: 'danger',
                                      requireConfirm: true,
                                      confirmLabel: 'Confirm Cancel',
                                      disabled: isBusy,
                                      onClick: () =>
                                        handleUpdateTransferStatus(tr._id, 'cancelled')
                                    }
                                  ]}
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )
                ) : (
                  <>
                    <div className="hidden @[560px]:block bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/[0.08] overflow-hidden">
                      <div className="overflow-x-auto scrollbar-none">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 dark:bg-[#24242B] border-b border-slate-100 dark:border-white/[0.06] text-slate-500 dark:text-zinc-400 text-xs font-semibold">
                            <tr>
                              <th className="py-3 px-3 @[860px]:px-4 font-semibold">
                                Transfer Route
                              </th>
                              <th className="py-3 px-3 @[860px]:px-4 font-semibold">
                                Items Manifest
                              </th>
                              <th className="hidden @[860px]:table-cell py-3 px-4 font-semibold">
                                Notes
                              </th>
                              <th className="hidden @[720px]:table-cell py-3 px-3 @[860px]:px-4 font-semibold">
                                Status
                              </th>
                              <th className="py-3 pr-4 pl-2 text-right font-semibold">
                                Actions
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] text-slate-700 dark:text-zinc-300">
                            {loadingTransfers ? (
                              Array.from({ length: 4 }).map((_, i) => (
                                <tr key={i} className="animate-pulse">
                                  <td className="py-3 px-3 @[860px]:px-4">
                                    <div className="h-3.5 bg-slate-200 dark:bg-[#24242B] rounded w-44 mb-1" />
                                    <div className="h-2.5 bg-slate-100 dark:bg-[#24242B] rounded w-24" />
                                  </td>
                                  <td className="py-3 px-3 @[860px]:px-4">
                                    <div className="h-3.5 bg-slate-200 dark:bg-[#24242B] rounded w-36" />
                                  </td>
                                  <td className="hidden @[860px]:table-cell py-3 px-4">
                                    <div className="h-3 bg-slate-200 dark:bg-[#24242B] rounded w-32" />
                                  </td>
                                  <td className="hidden @[720px]:table-cell py-3 px-3 @[860px]:px-4">
                                    <div className="h-4 bg-slate-200 dark:bg-[#24242B] rounded w-16" />
                                  </td>
                                  <td className="py-3 pr-4 pl-2 text-right">
                                    <div className="h-6 bg-slate-200 dark:bg-[#24242B] rounded w-20 ml-auto" />
                                  </td>
                                </tr>
                              ))
                            ) : pagedTransfers.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={5}
                                  className="py-10 text-center text-slate-500 dark:text-zinc-400"
                                >
                                  No inter-branch stock transfers logged for{' '}
                                  {getBranchName(activeBranchId)}
                                </td>
                              </tr>
                            ) : (
                              pagedTransfers.map(tr => {
                                const isBusy = updatingTransferId === tr._id;
                                const createdLabel = tr.createdAt
                                  ? new Date(tr.createdAt).toLocaleDateString('en-IN', {
                                      day: '2-digit',
                                      month: 'short',
                                      year: 'numeric'
                                    })
                                  : '';

                                return (
                                  <tr
                                    key={tr._id}
                                    className="hover:bg-slate-50/60 dark:hover:bg-[#24242B]/60 transition"
                                  >
                                    <td className="py-3 px-3 @[860px]:px-4 min-w-0">
                                      <div className="font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-1.5 flex-wrap">
                                        <span className="break-words leading-snug">
                                          {getBranchName(tr.fromBranchId)}
                                        </span>
                                        <ArrowRight className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                                        <span className="break-words leading-snug">
                                          {getBranchName(tr.toBranchId)}
                                        </span>
                                      </div>
                                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums break-words leading-snug">
                                        {tr.transferNumber || tr._id.slice(-8)}
                                        {createdLabel ? ` · ${createdLabel}` : ''}
                                        <span className="@[720px]:hidden">
                                          {' '}
                                          · {formatTransferStatusLabel(tr.status)}
                                        </span>
                                      </div>
                                      {tr.notes && (
                                        <div className="@[860px]:hidden text-[11px] text-slate-400 dark:text-zinc-500 mt-0.5 break-words leading-snug">
                                          {tr.notes}
                                        </div>
                                      )}
                                    </td>

                                    <td className="py-3 px-3 @[860px]:px-4">
                                      <div className="space-y-1">
                                        {(tr.items || []).map((line, idx) => (
                                          <div key={`${tr._id}-${idx}`} className="text-xs">
                                            <span className="font-medium text-slate-800 dark:text-zinc-100">
                                              {line.itemName}
                                            </span>
                                            <span className="text-slate-500 dark:text-zinc-400 tabular-nums ml-1.5">
                                              × {line.quantity} {line.unit || 'units'}
                                            </span>
                                          </div>
                                        ))}
                                      </div>
                                    </td>

                                    <td className="hidden @[860px]:table-cell py-3 px-4 text-slate-500 dark:text-zinc-400 break-words leading-snug">
                                      {tr.notes || 'No notes'}
                                    </td>

                                    <td className="hidden @[720px]:table-cell py-3 px-3 @[860px]:px-4">
                                      <span
                                        className={`text-xs font-semibold ${
                                          tr.status === 'received'
                                            ? 'text-emerald-600 dark:text-emerald-400'
                                            : tr.status === 'in_transit'
                                            ? 'text-sky-600 dark:text-sky-400'
                                            : tr.status === 'cancelled'
                                            ? 'text-rose-600 dark:text-rose-400'
                                            : 'text-amber-600 dark:text-amber-400'
                                        }`}
                                      >
                                        {formatTransferStatusLabel(tr.status)}
                                      </span>
                                    </td>

                                    <td className="py-3 pr-4 pl-2 text-right">
                                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                        {(tr.status === 'requested' || tr.status === 'pending') && (
                                          <button
                                            type="button"
                                            disabled={isBusy}
                                            onClick={() =>
                                              handleUpdateTransferStatus(tr._id, 'in_transit')
                                            }
                                            className={`${DENTAL_ROW_CTA_CLASS} disabled:opacity-50`}
                                          >
                                            <Send className="w-3 h-3 shrink-0" />
                                            <span>Dispatch</span>
                                          </button>
                                        )}

                                        {tr.status === 'in_transit' && (
                                          <button
                                            type="button"
                                            disabled={isBusy}
                                            onClick={() =>
                                              handleUpdateTransferStatus(tr._id, 'received')
                                            }
                                            className={`${DENTAL_ROW_CTA_CLASS} disabled:opacity-50`}
                                          >
                                            <PackageCheck className="w-3 h-3 shrink-0" />
                                            <span>Receive</span>
                                          </button>
                                        )}

                                        {tr.status !== 'received' && tr.status !== 'cancelled' && (
                                          <DentalActionMenu
                                            ariaLabel="Transfer actions"
                                            items={[
                                              {
                                                id: 'cancel',
                                                label: 'Cancel Transfer',
                                                icon: <X className="w-3.5 h-3.5" />,
                                                variant: 'danger',
                                                requireConfirm: true,
                                                confirmLabel: 'Confirm Cancel',
                                                disabled: isBusy,
                                                onClick: () =>
                                                  handleUpdateTransferStatus(tr._id, 'cancelled')
                                              }
                                            ]}
                                          />
                                        )}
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

                    {/* Mobile Transfers Cards */}
                    <div className="@[560px]:hidden space-y-2.5">
                      {loadingTransfers ? (
                        Array.from({ length: 3 }).map((_, i) => (
                          <div
                            key={i}
                            className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] space-y-2 animate-pulse"
                          >
                            <div className="h-3.5 bg-slate-200 dark:bg-[#24242B] rounded w-2/3" />
                            <div className="h-3 bg-slate-100 dark:bg-[#24242B] rounded w-1/2" />
                          </div>
                        ))
                      ) : pagedTransfers.length === 0 ? (
                        <div className="p-8 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] text-center text-xs text-slate-500 dark:text-zinc-400">
                          No inter-branch stock transfers logged for{' '}
                          {getBranchName(activeBranchId)}
                        </div>
                      ) : (
                        pagedTransfers.map(tr => {
                          const isBusy = updatingTransferId === tr._id;
                          const createdLabel = tr.createdAt
                            ? new Date(tr.createdAt).toLocaleDateString('en-IN', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric'
                              })
                            : '';

                          return (
                            <div
                              key={tr._id}
                              className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] space-y-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="font-semibold text-xs text-slate-900 dark:text-zinc-100 flex items-center gap-1.5 flex-wrap">
                                    <span>{getBranchName(tr.fromBranchId)}</span>
                                    <ArrowRight className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                                    <span>{getBranchName(tr.toBranchId)}</span>
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                                    {tr.transferNumber || tr._id.slice(-8)}
                                    {createdLabel ? ` · ${createdLabel}` : ''}
                                  </div>
                                </div>

                                <span
                                  className={`text-xs font-semibold shrink-0 ${
                                    tr.status === 'received'
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : tr.status === 'in_transit'
                                      ? 'text-sky-600 dark:text-sky-400'
                                      : tr.status === 'cancelled'
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : 'text-amber-600 dark:text-amber-400'
                                  }`}
                                >
                                  {formatTransferStatusLabel(tr.status)}
                                </span>
                              </div>

                              <div className="space-y-0.5">
                                {(tr.items || []).map((line, idx) => (
                                  <div
                                    key={`${tr._id}-${idx}`}
                                    className="text-xs text-slate-700 dark:text-zinc-300"
                                  >
                                    <span className="font-medium text-slate-800 dark:text-zinc-100">
                                      {line.itemName}
                                    </span>
                                    <span className="text-slate-500 dark:text-zinc-400 tabular-nums ml-1.5">
                                      × {line.quantity} {line.unit || 'units'}
                                    </span>
                                  </div>
                                ))}
                              </div>

                              {tr.notes && (
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                                  {tr.notes}
                                </div>
                              )}

                              {tr.status !== 'received' && tr.status !== 'cancelled' && (
                                <div className="flex items-center justify-end gap-1.5 pt-1">
                                  {(tr.status === 'requested' || tr.status === 'pending') && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() =>
                                        handleUpdateTransferStatus(tr._id, 'in_transit')
                                      }
                                      className={`${DENTAL_ROW_CTA_CLASS} disabled:opacity-50`}
                                    >
                                      <Send className="w-3 h-3 shrink-0" />
                                      <span>Dispatch</span>
                                    </button>
                                  )}

                                  {tr.status === 'in_transit' && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() =>
                                        handleUpdateTransferStatus(tr._id, 'received')
                                      }
                                      className={`${DENTAL_ROW_CTA_CLASS} disabled:opacity-50`}
                                    >
                                      <PackageCheck className="w-3 h-3 shrink-0" />
                                      <span>Receive</span>
                                    </button>
                                  )}

                                  <DentalActionMenu
                                    ariaLabel="Transfer actions"
                                    items={[
                                      {
                                        id: 'cancel',
                                        label: 'Cancel Transfer',
                                        icon: <X className="w-3.5 h-3.5" />,
                                        variant: 'danger',
                                        requireConfirm: true,
                                        confirmLabel: 'Confirm Cancel',
                                        disabled: isBusy,
                                        onClick: () =>
                                          handleUpdateTransferStatus(tr._id, 'cancelled')
                                      }
                                    ]}
                                  />
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </>
                ))}
            </div>
          </div>

          {/* Right Paged Split Inspector */}
          <DentalSplitInspector
            isOpen={inspectorMode !== null}
            onClose={() => setInspectorMode(null)}
            title={inspectorTitle}
            subtitle={inspectorSubtitle}
            flushBody
            heightClassName="max-h-full"
            panelKey={
              inspectorMode === 'transfer'
                ? 'inventory-transfer'
                : inspectorMode === 'adjust'
                ? `inventory-adjust-${adjustItem?._id || ''}`
                : editingItem
                ? `inventory-edit-${editingItem._id}`
                : 'inventory-new'
            }
          >
            {inspectorMode === 'item' && (
              <DentalPagedForm
                blocks={itemFormBlocks}
                resetKey={editingItem ? `edit-${editingItem._id}` : 'new-item'}
                onSubmit={handleSubmit}
                onCancel={() => setInspectorMode(null)}
                submitLabel={editingItem ? 'Save Changes' : 'Add Item'}
                submittingLabel="Saving..."
                isSubmitting={isSubmitting}
                submitIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
              />
            )}

            {inspectorMode === 'adjust' && adjustItem && (
              <DentalPagedForm
                blocks={adjustFormBlocks}
                resetKey={`adjust-${adjustItem._id}`}
                onSubmit={handleSubmitAdjust}
                onCancel={() => setInspectorMode(null)}
                submitLabel="Apply Stock Adjustment"
                submittingLabel="Updating..."
                isSubmitting={isSubmittingAdjust}
                submitIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
              />
            )}

            {inspectorMode === 'transfer' && (
              <DentalPagedForm
                blocks={transferFormBlocks}
                resetKey="new-transfer"
                onSubmit={handleCreateTransfer}
                onCancel={() => setInspectorMode(null)}
                submitLabel="Submit Transfer Request"
                submittingLabel="Submitting..."
                isSubmitting={isSubmittingTransfer}
                submitDisabled={transferForm.items.length === 0}
                submitIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
              />
            )}
          </DentalSplitInspector>
        </div>

        {/* Bulk CSV Importer Modal */}
        <BulkCsvImporterModal
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          entityType="inventory"
          branchId={activeBranchId}
          onImported={() => {
            fetchInventory();
          }}
        />
      </div>
    </MotionConfig>
  );
};
