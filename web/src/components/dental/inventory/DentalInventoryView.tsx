'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import { Tenant } from '@/types';
import { DentalInventoryItem } from '@/types/dental';
import { useBranch } from '@/context/BranchContext';
import { apiClient } from '@/lib/api';
import { BulkCsvImporterModal } from '../migration/BulkCsvImporterModal';
import {
  Package,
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
  Upload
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

const SHEET_SPRING = { type: 'spring' as const, stiffness: 420, damping: 34, mass: 0.85 };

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

  // Stock Item Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<DentalInventoryItem | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Stock Transfer Modal State
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [isSubmittingTransfer, setIsSubmittingTransfer] = useState(false);
  const [confirmCancelTransferId, setConfirmCancelTransferId] = useState<string | null>(null);
  const [updatingTransferId, setUpdatingTransferId] = useState<string | null>(null);

  // Stock Item Form State
  const [formData, setFormData] = useState({
    name: '',
    category: 'restorative' as DentalInventoryItem['category'],
    sku: '',
    currentStock: 10,
    minAlertThreshold: 4,
    unit: 'boxes',
    costPerUnit: 500,
    supplierName: '',
    batchNumber: '',
    expiryDate: '',
    location: 'Central Sterilization'
  });

  // Stock Transfer Form State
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
      // Handle quietly if endpoint is not yet seeded
    } finally {
      setLoadingTransfers(false);
    }
  }, [activeBranchId]);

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
        // Handle quietly if endpoint is not yet seeded
      })
      .finally(() => {
        if (active) setLoadingTransfers(false);
      });

    return () => {
      active = false;
    };
  }, [activeBranchId, showNotice]);

  useEffect(() => {
    if (!isModalOpen && !isTransferModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsModalOpen(false);
        setIsTransferModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isModalOpen, isTransferModalOpen]);

  const handleOpenAddModal = () => {
    setEditingItem(null);
    setFormData({
      name: '',
      category: 'restorative',
      sku: '',
      currentStock: 10,
      minAlertThreshold: 4,
      unit: 'boxes',
      costPerUnit: 500,
      supplierName: '',
      batchNumber: '',
      expiryDate: '',
      location: 'Central Sterilization'
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (item: DentalInventoryItem) => {
    setEditingItem(item);
    setFormData({
      name: item.name,
      category: item.category,
      sku: item.sku || '',
      currentStock: item.currentStock,
      minAlertThreshold: item.minAlertThreshold,
      unit: item.unit,
      costPerUnit: item.costPerUnit,
      supplierName: item.supplierName || '',
      batchNumber: item.batchNumber || '',
      expiryDate: item.expiryDate ? new Date(item.expiryDate).toISOString().split('T')[0] : '',
      location: item.location || ''
    });
    setIsModalOpen(true);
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
      setIsModalOpen(false);
      fetchInventory();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not save inventory item';
      showNotice('error', msg);
    } finally {
      setIsSubmitting(false);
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
      setConfirmDeleteId(null);
      showNotice('success', `Removed "${item.name}" from inventory`);
      fetchInventory();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not delete item';
      showNotice('error', msg);
    }
  };

  // Stock Transfer Handlers
  const handleOpenTransferModal = () => {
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
    setIsTransferModalOpen(true);
  };

  const handleAddTransferItem = () => {
    if (!pickerItemId) return;
    const found = items.find(i => i._id === pickerItemId);
    if (!found) return;
    const qty = Math.max(1, Number(pickerQty) || 1);

    setTransferForm(prev => {
      const exists = prev.items.some(i => i.inventoryItemId === found._id);
      if (exists) {
        return {
          ...prev,
          items: prev.items.map(i =>
            i.inventoryItemId === found._id ? { ...i, quantity: i.quantity + qty } : i
          )
        };
      }
      return {
        ...prev,
        items: [
          ...prev.items,
          {
            inventoryItemId: found._id,
            itemName: found.name,
            sku: found.sku || '',
            batchNumber: found.batchNumber || '',
            quantity: qty,
            unit: found.unit || 'units'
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
      setIsTransferModalOpen(false);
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
      setConfirmCancelTransferId(null);
      showNotice('success', `Transfer marked ${formatTransferStatusLabel(status)}`);
      await Promise.all([fetchTransfers(), fetchInventory()]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not update transfer status';
      showNotice('error', msg);
    } finally {
      setUpdatingTransferId(null);
    }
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
      (item.supplierName && item.supplierName.toLowerCase().includes(q));
    return matchesCat && matchesSearch;
  });

  const inputClass =
    'w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/[0.12] bg-slate-50 dark:bg-[#24242B] text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-teal-500';

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-4">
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
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
            <span className="text-xs font-medium text-slate-500 dark:text-zinc-400 block">
              Total Inventory Items
            </span>
            <div className="text-xl font-semibold tabular-nums text-slate-900 dark:text-zinc-100 mt-1">
              {items.length} SKUs
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
            <span className="text-xs font-medium text-amber-600 dark:text-amber-400 flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Low Stock Alerts</span>
            </span>
            <div className="text-xl font-semibold tabular-nums text-amber-600 dark:text-amber-400 mt-1">
              {lowStockCount} Items
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
            <span className="text-xs font-medium text-rose-600 dark:text-rose-400 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              <span>Expiring within 30 Days</span>
            </span>
            <div className="text-xl font-semibold tabular-nums text-rose-600 dark:text-rose-400 mt-1">
              {expiringSoonCount} Batches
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

        {/* View Switcher & Primary Toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white dark:bg-[#1C1C22] p-4 rounded-2xl border border-slate-200/80 dark:border-white/[0.08]">
          <div className="flex flex-wrap items-center gap-3 flex-1">
            {/* Segmented Mode Control */}
            <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-[#24242B] border border-slate-200/70 dark:border-white/[0.06]">
              <button
                type="button"
                onClick={() => setActiveView('stock')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                  activeView === 'stock'
                    ? 'bg-white dark:bg-[#121216] text-teal-700 dark:text-teal-300 shadow-xs'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                }`}
              >
                Stock Inventory
              </button>
              <button
                type="button"
                onClick={() => setActiveView('transfers')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                  activeView === 'transfers'
                    ? 'bg-white dark:bg-[#121216] text-teal-700 dark:text-teal-300 shadow-xs'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                }`}
              >
                Inter-Branch Transfers ({transfers.length})
              </button>
            </div>

            {activeView === 'stock' && (
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search consumable, SKU, or vendor"
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#24242B] text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-teal-500"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeView === 'stock' && (
              <select
                value={selectedCategory}
                onChange={e => setSelectedCategory(e.target.value)}
                className="px-3 py-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#24242B] text-slate-700 dark:text-zinc-200 cursor-pointer focus:outline-none"
              >
                {INVENTORY_CATEGORIES.map(c => (
                  <option key={c} value={c}>
                    {formatCategoryLabel(c)}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => {
                fetchInventory();
                fetchTransfers();
              }}
              className="p-2 rounded-xl border border-slate-200 dark:border-white/[0.1] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-600 dark:text-zinc-300 transition cursor-pointer"
              title="Refresh Inventory"
            >
              <RefreshCw
                className={`w-4 h-4 ${loading || loadingTransfers ? 'animate-spin' : ''}`}
              />
            </button>

            <button
              type="button"
              onClick={() => setIsImportModalOpen(true)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/[0.12] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-700 dark:text-zinc-100 font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer"
              title="Import Inventory from CSV"
            >
              <Upload className="w-3.5 h-3.5 text-teal-600" />
              <span>Import CSV</span>
            </button>

            <button
              type="button"
              onClick={handleOpenTransferModal}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/[0.12] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-700 dark:text-zinc-100 font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer"
            >
              <Truck className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <span>Request Transfer</span>
            </button>

            <button
              type="button"
              onClick={handleOpenAddModal}
              className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Stock Item</span>
            </button>
          </div>
        </div>

        {/* View 1: Stock Inventory Table */}
        {activeView === 'stock' && (
          <div className="bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/[0.08] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-[#24242B] border-b border-slate-100 dark:border-white/[0.06] text-slate-500 dark:text-zinc-400 text-xs font-semibold">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Item and SKU</th>
                    <th className="py-3 px-4 font-semibold">Category</th>
                    <th className="py-3 px-4 font-semibold">Current Stock</th>
                    <th className="py-3 px-4 font-semibold">Cost per Unit</th>
                    <th className="py-3 px-4 font-semibold">Batch and Expiry</th>
                    <th className="py-3 px-4 font-semibold">Storage Location</th>
                    <th className="py-3 px-4 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] text-slate-700 dark:text-zinc-300">
                  {loading ? (
                    Array.from({ length: 4 }).map((_, i) => (
                      <tr key={i} className="animate-pulse">
                        <td className="py-3 px-4">
                          <div className="h-3.5 bg-slate-200 dark:bg-[#24242B] rounded w-36 mb-1" />
                          <div className="h-2.5 bg-slate-100 dark:bg-[#24242B] rounded w-24" />
                        </td>
                        <td className="py-3 px-4">
                          <div className="h-4 bg-slate-200 dark:bg-[#24242B] rounded w-20" />
                        </td>
                        <td className="py-3 px-4">
                          <div className="h-4 bg-slate-200 dark:bg-[#24242B] rounded w-16" />
                        </td>
                        <td className="py-3 px-4">
                          <div className="h-3.5 bg-slate-200 dark:bg-[#24242B] rounded w-14" />
                        </td>
                        <td className="py-3 px-4">
                          <div className="h-3 bg-slate-200 dark:bg-[#24242B] rounded w-20" />
                        </td>
                        <td className="py-3 px-4">
                          <div className="h-3 bg-slate-200 dark:bg-[#24242B] rounded w-28" />
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="h-6 bg-slate-200 dark:bg-[#24242B] rounded w-16 ml-auto" />
                        </td>
                      </tr>
                    ))
                  ) : filteredItems.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500 dark:text-zinc-400">
                        No inventory records found for {getBranchName(activeBranchId)}.
                      </td>
                    </tr>
                  ) : (
                    filteredItems.map(item => {
                      const isLow = item.currentStock <= item.minAlertThreshold;
                      const isExpSoon =
                        Boolean(
                          item.expiryDate &&
                            new Date(item.expiryDate).getTime() <= thirtyDaysAheadMs
                        );
                      const isConfirmingDelete = confirmDeleteId === item._id;

                      return (
                        <tr
                          key={item._id}
                          className="hover:bg-slate-50/60 dark:hover:bg-[#24242B]/60 transition"
                        >
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                              <span>{item.name}</span>
                              {isLow && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                                  <AlertTriangle className="w-3 h-3" />
                                  <span>Low Stock</span>
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                              {item.sku || 'No SKU'} · {item.supplierName || 'Clinic Vendor'}
                            </div>
                          </td>

                          <td className="py-3 px-4 text-slate-600 dark:text-zinc-300">
                            {formatCategoryLabel(item.category)}
                          </td>

                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleQuickStockAdjust(item, -1)}
                                className="text-slate-400 hover:text-slate-700 dark:hover:text-zinc-100 transition cursor-pointer"
                                title="Decrement 1"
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
                              >
                                <PlusCircle className="w-4 h-4" />
                              </button>
                            </div>
                          </td>

                          <td className="py-3 px-4 tabular-nums font-semibold text-slate-900 dark:text-zinc-100">
                            ₹{item.costPerUnit.toLocaleString('en-IN')}
                          </td>

                          <td className="py-3 px-4">
                            <div className="tabular-nums text-xs text-slate-700 dark:text-zinc-300">
                              {item.expiryDate
                                ? new Date(item.expiryDate).toLocaleDateString('en-IN', {
                                    day: '2-digit',
                                    month: 'short',
                                    year: 'numeric'
                                  })
                                : 'No expiry'}
                            </div>
                            {isExpSoon && (
                              <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400 flex items-center gap-1 mt-0.5">
                                <Clock className="w-3 h-3" />
                                <span>Expiring soon</span>
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-4 text-slate-500 dark:text-zinc-400">
                            <div className="flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                              <span className="truncate">{item.location || 'Central Shelf'}</span>
                            </div>
                          </td>

                          <td className="py-3 px-4 text-right">
                            {isConfirmingDelete ? (
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteItem(item)}
                                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1 rounded-lg text-[11px] font-medium text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditModal(item)}
                                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#24242B] text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-100 transition cursor-pointer"
                                  title="Edit Item"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(item._id)}
                                  className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition cursor-pointer"
                                  title="Delete Item"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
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
        )}

        {/* View 2: Inter-Branch Stock Transfers */}
        {activeView === 'transfers' && (
          <div className="bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/[0.08] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-[#24242B] border-b border-slate-100 dark:border-white/[0.06] text-slate-500 dark:text-zinc-400 text-xs font-semibold">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Transfer Route</th>
                    <th className="py-3 px-4 font-semibold">Items Manifest</th>
                    <th className="py-3 px-4 font-semibold">Notes</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 text-right font-semibold">Logistics Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] text-slate-700 dark:text-zinc-300">
                  {loadingTransfers ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-500 dark:text-zinc-400">
                        Loading inter-branch stock transfers
                      </td>
                    </tr>
                  ) : transfers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-500 dark:text-zinc-400">
                        No inter-branch stock transfers logged for {getBranchName(activeBranchId)}.
                      </td>
                    </tr>
                  ) : (
                    transfers.map(tr => {
                      const isConfirmingCancel = confirmCancelTransferId === tr._id;
                      const isBusy = updatingTransferId === tr._id;

                      return (
                        <tr
                          key={tr._id}
                          className="hover:bg-slate-50/60 dark:hover:bg-[#24242B]/60 transition"
                        >
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-1.5 flex-wrap">
                              <span>{getBranchName(tr.fromBranchId)}</span>
                              <ArrowRight className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                              <span>{getBranchName(tr.toBranchId)}</span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                              {tr.transferNumber || tr._id.slice(-8)}
                              {tr.createdAt
                                ? ` · ${new Date(tr.createdAt).toLocaleDateString('en-IN', {
                                    day: '2-digit',
                                    month: 'short',
                                    year: 'numeric'
                                  })}`
                                : ''}
                            </div>
                          </td>

                          <td className="py-3 px-4">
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

                          <td className="py-3 px-4 text-slate-500 dark:text-zinc-400 max-w-xs truncate">
                            {tr.notes || 'Standard clinic stock replenishment'}
                          </td>

                          <td className="py-3 px-4">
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

                          <td className="py-3 px-4 text-right">
                            {isConfirmingCancel ? (
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleUpdateTransferStatus(tr._id, 'cancelled')}
                                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                                >
                                  Confirm Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmCancelTransferId(null)}
                                  className="px-2 py-1 rounded-lg text-[11px] font-medium text-slate-500 dark:text-zinc-400 cursor-pointer"
                                >
                                  Back
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center justify-end gap-1.5">
                                {(tr.status === 'requested' || tr.status === 'pending') && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleUpdateTransferStatus(tr._id, 'in_transit')}
                                    className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                  >
                                    <Send className="w-3 h-3" />
                                    <span>Dispatch</span>
                                  </button>
                                )}

                                {tr.status === 'in_transit' && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleUpdateTransferStatus(tr._id, 'received')}
                                    className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                  >
                                    <PackageCheck className="w-3 h-3" />
                                    <span>Receive</span>
                                  </button>
                                )}

                                {tr.status !== 'received' && tr.status !== 'cancelled' && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => setConfirmCancelTransferId(tr._id)}
                                    className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/[0.1] hover:bg-rose-50 dark:hover:bg-rose-950/30 text-slate-600 dark:text-zinc-300 hover:text-rose-600 dark:hover:text-rose-400 text-[11px] font-medium cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                )}
                              </div>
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
        )}

        {/* Create / Edit Stock Item Liquid Glass Sheet */}
        <AnimatePresence>
          {isModalOpen && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4"
              onMouseDown={e => {
                if (e.target === e.currentTarget) setIsModalOpen(false);
              }}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.97, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: 10 }}
                transition={SHEET_SPRING}
                className="bg-white/92 dark:bg-[#1C1C22]/92 backdrop-blur-2xl rounded-3xl border border-slate-200/90 dark:border-white/[0.12] max-w-lg w-full max-h-[90vh] flex flex-col shadow-[0_24px_60px_-12px_rgba(15,23,42,0.25)] dark:shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)] overflow-hidden"
              >
                <div className="px-5 py-4 shrink-0 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-teal-600 text-white flex items-center justify-center">
                      <Package className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-sm text-slate-900 dark:text-zinc-100">
                        {editingItem ? 'Edit Consumable Item' : 'Add New Inventory Item'}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-zinc-400">
                        Track clinical consumables, batches, and restock thresholds
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleSubmit} className="px-5 pb-5 overflow-y-auto space-y-3 flex-1">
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
                      <select
                        value={formData.category}
                        onChange={e =>
                          setFormData({
                            ...formData,
                            category: e.target.value as DentalInventoryItem['category']
                          })
                        }
                        className={`${inputClass} cursor-pointer`}
                      >
                        {INVENTORY_CATEGORIES.filter(c => c !== 'All').map(c => (
                          <option key={c} value={c}>
                            {formatCategoryLabel(c)}
                          </option>
                        ))}
                      </select>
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

                  <div className="grid grid-cols-3 gap-3">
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
                        Alert Threshold
                      </label>
                      <input
                        type="number"
                        min={1}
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
                        Supplier / Vendor Name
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

                  <div className="flex items-center justify-end gap-2 pt-3">
                    <button
                      type="button"
                      onClick={() => setIsModalOpen(false)}
                      className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] text-xs text-slate-600 dark:text-zinc-300 font-medium cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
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
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Inter-Branch Stock Transfer Liquid Glass Sheet */}
        <AnimatePresence>
          {isTransferModalOpen && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4"
              onMouseDown={e => {
                if (e.target === e.currentTarget) setIsTransferModalOpen(false);
              }}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.97, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: 10 }}
                transition={SHEET_SPRING}
                className="bg-white/92 dark:bg-[#1C1C22]/92 backdrop-blur-2xl rounded-3xl border border-slate-200/90 dark:border-white/[0.12] max-w-xl w-full max-h-[90vh] flex flex-col shadow-[0_24px_60px_-12px_rgba(15,23,42,0.25)] dark:shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)] overflow-hidden"
              >
                <div className="px-5 py-4 shrink-0 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-teal-600 text-white flex items-center justify-center">
                      <Truck className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-sm text-slate-900 dark:text-zinc-100">
                        Inter-Branch Stock Transfer
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-zinc-400">
                        Move consumables safely between clinic branches with dispatch and receipt tracking
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsTransferModalOpen(false)}
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form
                  onSubmit={handleCreateTransfer}
                  className="px-5 pb-5 overflow-y-auto space-y-3.5 flex-1"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        Source Branch *
                      </label>
                      <select
                        required
                        value={transferForm.fromBranchId}
                        onChange={e => {
                          setTransferForm({
                            ...transferForm,
                            fromBranchId: e.target.value,
                            items: []
                          });
                          setPickerItemId('');
                        }}
                        className={`${inputClass} cursor-pointer`}
                      >
                        <option value="">Select source branch</option>
                        {availableBranches.map((b: InventoryBranchOption) => {
                          const id = getBranchId(b);
                          return (
                            <option key={id} value={id}>
                              {b.name || id}
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        Destination Branch *
                      </label>
                      <select
                        required
                        value={transferForm.toBranchId}
                        onChange={e =>
                          setTransferForm({ ...transferForm, toBranchId: e.target.value })
                        }
                        className={`${inputClass} cursor-pointer`}
                      >
                        <option value="">Select destination branch</option>
                        {availableBranches.map((b: InventoryBranchOption) => {
                          const id = getBranchId(b);
                          return (
                            <option key={id} value={id}>
                              {b.name || id}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  </div>

                  {/* Transfer Line Items Picker */}
                  <div className="p-3.5 rounded-2xl bg-slate-50/90 dark:bg-[#121216] border border-slate-200/80 dark:border-white/[0.08] space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-800 dark:text-zinc-100">
                        Transfer Line Items
                      </span>
                      <span className="text-[11px] tabular-nums text-slate-500 dark:text-zinc-400">
                        {transferForm.items.length} selected
                      </span>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <select
                        value={pickerItemId}
                        onChange={e => setPickerItemId(e.target.value)}
                        className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#24242B] text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-teal-500 cursor-pointer"
                      >
                        <option value="">Select stock consumable</option>
                        {items
                          .filter(
                            item =>
                              !transferForm.fromBranchId ||
                              !item.branchId ||
                              item.branchId === transferForm.fromBranchId
                          )
                          .map(item => (
                            <option key={item._id} value={item._id}>
                              {item.name} ({item.currentStock} {item.unit})
                            </option>
                          ))}
                      </select>

                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={1}
                          value={pickerQty}
                          onChange={e => setPickerQty(Number(e.target.value))}
                          className="w-20 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#24242B] text-xs tabular-nums text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-teal-500"
                          title="Quantity to transfer"
                        />
                        <button
                          type="button"
                          onClick={handleAddTransferItem}
                          disabled={!pickerItemId}
                          className="px-3 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-40 text-white text-xs font-semibold transition cursor-pointer shrink-0"
                        >
                          Add
                        </button>
                      </div>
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

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsTransferModalOpen(false)}
                      className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] text-xs text-slate-600 dark:text-zinc-300 font-medium cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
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
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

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
