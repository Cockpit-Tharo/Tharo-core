'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import { Tenant } from '@/types';
import { DentalInventoryItem } from '@/types/dental';
import { useBranch } from '@/context/BranchContext';
import { apiClient } from '@/lib/api';
import { BulkCsvImporterModal } from '../migration/BulkCsvImporterModal';
import {
  TAB_SPRING,
  DENTAL_INPUT_CLASS,
  DENTAL_CHECKBOX_CLASS,
  DENTAL_ROW_CTA_CLASS,
  downloadCsvFile
} from '../shared/DentalMotionAndUI';
import { DentalSplitInspector } from '../shared/DentalInspectorContext';
import { DentalActionMenu } from '../shared/DentalActionPopover';
import { DentalSelect } from '../shared/DentalSelect';
import {
  Plus,
  Search,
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
  SlidersHorizontal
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
  branches: propBranches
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

  const filteredItems = items.filter(item => {
    const matchesCat = selectedCategory === 'All' || item.category === selectedCategory;
    const q = searchQuery.toLowerCase().trim();
    const matchesSearch =
      !q ||
      item.name.toLowerCase().includes(q) ||
      (item.sku && item.sku.toLowerCase().includes(q)) ||
      (item.supplierName && item.supplierName.toLowerCase().includes(q)) ||
      (item.batchNumber && item.batchNumber.toLowerCase().includes(q));
    return matchesCat && matchesSearch;
  });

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
                Total Inventory SKUs
              </span>
              <div className="text-xl font-semibold tabular-nums text-slate-900 dark:text-zinc-100 mt-1">
                {items.length}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
              <span className="text-xs font-medium text-amber-600 dark:text-amber-400 flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Low Stock Alerts</span>
              </span>
              <div className="text-xl font-semibold tabular-nums text-amber-600 dark:text-amber-400 mt-1">
                {lowStockCount}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
              <span className="text-xs font-medium text-rose-600 dark:text-rose-400 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                <span>Expiring within 30 Days</span>
              </span>
              <div className="text-xl font-semibold tabular-nums text-rose-600 dark:text-rose-400 mt-1">
                {expiringSoonCount}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
              <span className="text-xs font-medium text-teal-600 dark:text-teal-400 block">
                Total Stock Valuation
              </span>
              <div className="text-xl font-semibold tabular-nums text-teal-700 dark:text-teal-300 mt-1">
                ₹{totalValuation.toLocaleString('en-IN')}
              </div>
            </div>
          </div>

          {/* Context-Aware View Switcher & Primary Toolbar */}
          <div className="flex flex-col @[940px]:flex-row @[940px]:items-center justify-between gap-3 bg-white dark:bg-[#1C1C22] p-3.5 rounded-2xl border border-slate-200/80 dark:border-white/[0.08]">
            <div className="flex flex-col @[700px]:flex-row @[700px]:items-center gap-2.5 flex-1 min-w-0">
              {/* Animated Segmented Mode Control */}
              <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#121216] border border-slate-200/70 dark:border-white/[0.08] max-w-full overflow-x-auto scrollbar-none shrink-0 self-start @[700px]:self-auto">
                {(
                  [
                    { id: 'stock', label: 'Stock Inventory' },
                    { id: 'transfers', label: `Inter-Branch Transfers (${transfers.length})` }
                  ] as const
                ).map(tab => {
                  const active = activeView === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveView(tab.id)}
                      className={`relative px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'text-teal-700 dark:text-teal-300'
                          : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="inventory-view-segmented-pill"
                          transition={TAB_SPRING}
                          className="absolute inset-0 rounded-lg bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 shadow-xs"
                        />
                      )}
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {activeView === 'stock' && (
                <div className="flex flex-col @[460px]:flex-row @[460px]:items-center gap-2 flex-1 min-w-0">
                  <div className="relative flex-1 min-w-[160px] @[700px]:max-w-xs">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={e => setSearchQuery(e.target.value)}
                      placeholder="Search item, SKU, batch, or vendor"
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200/90 dark:border-white/12 bg-slate-50/90 dark:bg-[#24242B] text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none transition-[border-color,box-shadow]"
                    />
                  </div>

                  <DentalSelect
                    value={selectedCategory}
                    onChange={setSelectedCategory}
                    ariaLabel="Filter inventory by category"
                    searchable={false}
                    minMenuWidth={180}
                    className="w-full @[460px]:w-auto min-w-[140px]"
                    options={INVENTORY_CATEGORIES.map(c => ({
                      value: c,
                      label: formatCategoryLabel(c)
                    }))}
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (activeView === 'stock') fetchInventory();
                  else fetchTransfers();
                }}
                className="p-2 rounded-xl border border-slate-200 dark:border-white/[0.1] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-600 dark:text-zinc-300 transition cursor-pointer shrink-0"
                title={activeView === 'stock' ? 'Refresh Inventory' : 'Refresh Transfers'}
              >
                <RefreshCw
                  className={`w-4 h-4 ${loading || loadingTransfers ? 'animate-spin' : ''}`}
                />
              </button>

              {activeView === 'stock' ? (
                <>
                  <button
                    type="button"
                    onClick={handleExportStockCsv}
                    disabled={items.length === 0}
                    className="hidden @[840px]:inline-flex px-3 py-2 rounded-xl border border-slate-200 dark:border-white/[0.12] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-700 dark:text-zinc-100 font-semibold text-xs items-center gap-1.5 transition cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                    <span>Export Stock CSV</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsImportModalOpen(true)}
                    className="hidden @[840px]:inline-flex px-3 py-2 rounded-xl border border-slate-200 dark:border-white/[0.12] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-700 dark:text-zinc-100 font-semibold text-xs items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Upload className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                    <span>Import CSV</span>
                  </button>

                  <div className="@[840px]:hidden shrink-0">
                    <DentalActionMenu
                      ariaLabel="Inventory tools"
                      buttonClassName="w-8 h-8 rounded-xl bg-white dark:bg-[#1C1C22]"
                      items={[
                        {
                          id: 'import-csv',
                          label: 'Import CSV',
                          icon: <Upload className="w-3.5 h-3.5" />,
                          onClick: () => setIsImportModalOpen(true)
                        },
                        {
                          id: 'export-stock-csv',
                          label: 'Export Stock CSV',
                          icon: <Download className="w-3.5 h-3.5" />,
                          disabled: items.length === 0,
                          onClick: handleExportStockCsv
                        }
                      ]}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleOpenAddInspector}
                    className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4 shrink-0" />
                    <span>Add Stock Item</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleExportTransfersCsv}
                    disabled={transfers.length === 0}
                    className="hidden @[840px]:inline-flex px-3 py-2 rounded-xl border border-slate-200 dark:border-white/[0.12] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-700 dark:text-zinc-100 font-semibold text-xs items-center gap-1.5 transition cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                    <span>Export Transfers CSV</span>
                  </button>

                  <div className="@[840px]:hidden shrink-0">
                    <DentalActionMenu
                      ariaLabel="Transfer tools"
                      buttonClassName="w-8 h-8 rounded-xl bg-white dark:bg-[#1C1C22]"
                      items={[
                        {
                          id: 'export-transfers-csv',
                          label: 'Export Transfers CSV',
                          icon: <Download className="w-3.5 h-3.5" />,
                          disabled: transfers.length === 0,
                          onClick: handleExportTransfersCsv
                        }
                      ]}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleOpenTransferInspector}
                    className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Truck className="w-4 h-4 shrink-0" />
                    <span>Request Transfer</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* View 1: Stock Inventory Table & Mobile Cards */}
          {activeView === 'stock' && (
            <>
              <div className="hidden @[560px]:block bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/[0.08] overflow-hidden">
                <div className="overflow-x-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-[#24242B] border-b border-slate-100 dark:border-white/[0.06] text-slate-500 dark:text-zinc-400 text-xs font-semibold">
                      <tr>
                        <th className="py-3 px-3 @[840px]:px-4 font-semibold">Item & SKU</th>
                        <th className="hidden @[840px]:table-cell py-3 px-3 @[1020px]:px-4 font-semibold">Category</th>
                        <th className="py-3 px-3 @[840px]:px-4 font-semibold whitespace-nowrap">Current Stock</th>
                        <th className="py-3 px-3 @[840px]:px-4 font-semibold whitespace-nowrap">Unit Cost & POS</th>
                        <th className="hidden @[920px]:table-cell py-3 px-3 @[1020px]:px-4 font-semibold">Batch & Expiry</th>
                        <th className="hidden @[1020px]:table-cell py-3 px-4 font-semibold">Storage Location</th>
                        <th className="py-3 pr-4 pl-2 text-right font-semibold whitespace-nowrap">Actions</th>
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
                      ) : filteredItems.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-10 text-center text-slate-500 dark:text-zinc-400">
                            No inventory records found for {getBranchName(activeBranchId)}
                          </td>
                        </tr>
                      ) : (
                        filteredItems.map(item => {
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
                              <td className="py-3 px-3 @[840px]:px-4 min-w-0 max-w-[200px] @[920px]:max-w-none">
                                <div className="font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-2 flex-wrap">
                                  <span className="truncate">{item.name}</span>
                                  {isLow && (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400 shrink-0">
                                      <AlertTriangle className="w-3 h-3" />
                                      <span>Low Stock</span>
                                    </span>
                                  )}
                                </div>
                                {(item.sku || item.supplierName) && (
                                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums truncate">
                                    {[item.sku, item.supplierName].filter(Boolean).join(' · ')}
                                  </div>
                                )}
                                <div className="@[840px]:hidden text-[11px] text-slate-400 dark:text-zinc-500 mt-0.5 tabular-nums truncate">
                                  {[
                                    formatCategoryLabel(item.category),
                                    item.batchNumber ? `Batch ${item.batchNumber}` : '',
                                    expiryLabel ? `Exp ${expiryLabel}` : '',
                                    isExpSoon ? 'Expiring soon' : ''
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </div>
                                <div className="hidden @[840px]:block @[920px]:hidden text-[11px] text-slate-400 dark:text-zinc-500 mt-0.5 tabular-nums truncate">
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
                                  <div className="hidden @[920px]:block @[1020px]:hidden text-[11px] text-slate-400 dark:text-zinc-500 mt-0.5 truncate">
                                    {item.location}
                                  </div>
                                )}
                              </td>

                              <td className="hidden @[840px]:table-cell py-3 px-3 @[1020px]:px-4 text-slate-600 dark:text-zinc-300 whitespace-nowrap">
                                {formatCategoryLabel(item.category)}
                              </td>

                              <td className="py-3 px-3 @[840px]:px-4 whitespace-nowrap">
                                <div className="flex items-center gap-2">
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

                              <td className="py-3 px-3 @[840px]:px-4 tabular-nums whitespace-nowrap">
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
                                <div className="flex items-center gap-1">
                                  <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                                  <span className="truncate">{item.location || 'Not assigned'}</span>
                                </div>
                              </td>

                              <td className="py-3 pr-4 pl-2 text-right whitespace-nowrap">
                                <div className="inline-flex justify-end">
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
                ) : filteredItems.length === 0 ? (
                  <div className="p-8 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] text-center text-xs text-slate-500 dark:text-zinc-400">
                    No inventory records found for {getBranchName(activeBranchId)}
                  </div>
                ) : (
                  filteredItems.map(item => {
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
          )}

          {/* View 2: Inter-Branch Stock Transfers */}
          {activeView === 'transfers' && (
            <>
              <div className="hidden @[560px]:block bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/[0.08] overflow-hidden">
                <div className="overflow-x-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-[#24242B] border-b border-slate-100 dark:border-white/[0.06] text-slate-500 dark:text-zinc-400 text-xs font-semibold">
                      <tr>
                        <th className="py-3 px-3 @[860px]:px-4 font-semibold">Transfer Route</th>
                        <th className="py-3 px-3 @[860px]:px-4 font-semibold">Items Manifest</th>
                        <th className="hidden @[860px]:table-cell py-3 px-4 font-semibold">Notes</th>
                        <th className="hidden @[720px]:table-cell py-3 px-3 @[860px]:px-4 font-semibold">Status</th>
                        <th className="py-3 pr-4 pl-2 text-right font-semibold whitespace-nowrap">Actions</th>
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
                      ) : transfers.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-10 text-center text-slate-500 dark:text-zinc-400">
                            No inter-branch stock transfers logged for {getBranchName(activeBranchId)}
                          </td>
                        </tr>
                      ) : (
                        transfers.map(tr => {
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
                              <td className="py-3 px-3 @[860px]:px-4 min-w-0 max-w-[200px] @[860px]:max-w-none">
                                <div className="font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-1.5 flex-wrap">
                                  <span className="truncate">{getBranchName(tr.fromBranchId)}</span>
                                  <ArrowRight className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                                  <span className="truncate">{getBranchName(tr.toBranchId)}</span>
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums truncate">
                                  {tr.transferNumber || tr._id.slice(-8)}
                                  {createdLabel ? ` · ${createdLabel}` : ''}
                                  <span className="@[720px]:hidden">
                                    {' '}
                                    · {formatTransferStatusLabel(tr.status)}
                                  </span>
                                </div>
                                {tr.notes && (
                                  <div className="@[860px]:hidden text-[11px] text-slate-400 dark:text-zinc-500 mt-0.5 truncate">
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

                              <td className="hidden @[860px]:table-cell py-3 px-4 text-slate-500 dark:text-zinc-400 max-w-xs truncate">
                                {tr.notes || 'No notes'}
                              </td>

                              <td className="hidden @[720px]:table-cell py-3 px-3 @[860px]:px-4 whitespace-nowrap">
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

                              <td className="py-3 pr-4 pl-2 text-right whitespace-nowrap">
                                <div className="inline-flex items-center justify-end gap-1.5">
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
                                          onClick: () => handleUpdateTransferStatus(tr._id, 'cancelled')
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
                ) : transfers.length === 0 ? (
                  <div className="p-8 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] text-center text-xs text-slate-500 dark:text-zinc-400">
                    No inter-branch stock transfers logged for {getBranchName(activeBranchId)}
                  </div>
                ) : (
                  transfers.map(tr => {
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
                            <div key={`${tr._id}-${idx}`} className="text-xs text-slate-700 dark:text-zinc-300">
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
                                  onClick: () => handleUpdateTransferStatus(tr._id, 'cancelled')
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
          )}
          </div>
        </div>

        {/* Non-blocking Split Inspector for Add/Edit Item, Adjust Batch Stock, and New Transfer */}
        <DentalSplitInspector
          isOpen={inspectorMode !== null}
          onClose={() => setInspectorMode(null)}
          title={inspectorTitle}
          subtitle={inspectorSubtitle}
          panelKey={
            inspectorMode === 'transfer'
              ? 'inventory-transfer'
              : inspectorMode === 'adjust'
              ? `inventory-adjust-${adjustItem?._id || ''}`
              : editingItem
              ? `inventory-edit-${editingItem._id}`
              : 'inventory-new'
          }
          footer={
            inspectorMode === 'transfer' ? (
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
                  form="inventory-transfer-form"
                  disabled={isSubmittingTransfer || transferForm.items.length === 0}
                  className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs transition cursor-pointer flex items-center gap-1.5 disabled:opacity-40"
                >
                  {isSubmittingTransfer ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  <span>Submit Transfer Request</span>
                </button>
              </div>
            ) : inspectorMode === 'adjust' ? (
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
                  form="inventory-adjust-form"
                  disabled={isSubmittingAdjust}
                  className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs transition cursor-pointer flex items-center gap-1.5 disabled:opacity-40"
                >
                  {isSubmittingAdjust ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  <span>Apply Stock Adjustment</span>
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
                  form="inventory-item-form"
                  disabled={isSubmitting}
                  className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs transition cursor-pointer flex items-center gap-1.5 disabled:opacity-40"
                >
                  {isSubmitting ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  <span>{editingItem ? 'Save Changes' : 'Add Item'}</span>
                </button>
              </div>
            )
          }
        >
          {inspectorMode === 'item' && (
            <form id="inventory-item-form" onSubmit={handleSubmit} className="space-y-3">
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

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                    Category *
                  </label>
                  <DentalSelect
                    value={formData.category}
                    onChange={val =>
                      setFormData({
                        ...formData,
                        category: val as DentalInventoryItem['category']
                      })
                    }
                    searchable={false}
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
                    onChange={e =>
                      setFormData({ ...formData, currentStock: Number(e.target.value) })
                    }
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
                    onChange={e =>
                      setFormData({ ...formData, costPerUnit: Number(e.target.value) })
                    }
                    className={`${inputClass} tabular-nums`}
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                    Expiry Date
                  </label>
                  <input
                    type="date"
                    value={formData.expiryDate}
                    onChange={e => setFormData({ ...formData, expiryDate: e.target.value })}
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
              </div>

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

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 space-y-2.5">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={formData.isSellable}
                    onChange={e => {
                      const checked = e.target.checked;
                      setFormData({
                        ...formData,
                        isSellable: checked,
                        sellingPrice:
                          checked && formData.sellingPrice <= 0
                            ? formData.costPerUnit
                            : formData.sellingPrice
                      });
                    }}
                    className={DENTAL_CHECKBOX_CLASS}
                  />
                  <span>Sellable at POS (Retail / Pharmacy)</span>
                </label>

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
            </form>
          )}

          {inspectorMode === 'adjust' && adjustItem && (
            <form id="inventory-adjust-form" onSubmit={handleSubmitAdjust} className="space-y-3.5">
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
                  <input
                    type="date"
                    value={adjustExpiryDate}
                    onChange={e => setAdjustExpiryDate(e.target.value)}
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
              </div>
            </form>
          )}

          {inspectorMode === 'transfer' && (
            <form
              id="inventory-transfer-form"
              onSubmit={handleCreateTransfer}
              className="space-y-3.5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                    Source Branch *
                  </label>
                  <DentalSelect
                    value={transferForm.fromBranchId}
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

                <div>
                  <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                    Destination Branch *
                  </label>
                  <DentalSelect
                    value={transferForm.toBranchId}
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

              {/* Transfer Line Items Picker (from selected source branch inventory) */}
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
                          selectedSourceRemaining > 0
                            ? Math.min(selectedSourceRemaining, rawVal)
                            : rawVal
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

                {transferForm.items.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    {transferForm.items.map(line => (
                      <div
                        key={line.inventoryItemId}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-[#1C1C22] border border-slate-200/70 dark:border-white/[0.08]"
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
                )}
              </div>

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
            </form>
          )}
        </DentalSplitInspector>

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
