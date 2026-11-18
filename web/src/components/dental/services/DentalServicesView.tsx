'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import { Tenant } from '@/types';
import { DentalInventoryItem, DentalService } from '@/types/dental';
import { useBranch } from '@/context/BranchContext';
import { apiClient } from '@/lib/api';
import { BulkCsvImporterModal } from '../migration/BulkCsvImporterModal';
import {
  Sparkles,
  Plus,
  Search,
  Clock,
  CheckCircle2,
  X,
  Edit2,
  Trash2,
  RefreshCw,
  Package,
  AlertCircle,
  Star,
  Upload
} from 'lucide-react';

export interface ServiceConsumableMapping {
  inventoryItemId: string;
  itemName: string;
  quantityPerProcedure: number;
}

export type DentalServiceWithConsumables = DentalService & {
  consumablesUsed?: ServiceConsumableMapping[];
};

interface DentalServicesViewProps {
  tenant?: Tenant | null;
  isDarkMode?: boolean;
  onServicesChanged?: (services: DentalService[]) => void;
  services?: DentalServiceWithConsumables[];
  onRefresh?: () => void;
  selectedBranch?: string;
}

const DENTAL_SERVICE_CATEGORIES = [
  'All',
  'Hygiene & Scaling',
  'Endodontics',
  'Prosthodontics',
  'Restorative',
  'Oral Surgery',
  'Surgery & Implants',
  'Orthodontics',
  'General & Consultation',
  'Cosmetic Dentistry'
];

const SHEET_SPRING = { type: 'spring' as const, stiffness: 420, damping: 34, mass: 0.85 };

export const DentalServicesView: React.FC<DentalServicesViewProps> = ({
  onServicesChanged,
  services: controlledServices,
  onRefresh,
  selectedBranch
}) => {
  const { selectedBranchId } = useBranch();
  const activeBranchId = selectedBranch || selectedBranchId || 'branch_calicut';

  const [fetchedServices, setFetchedServices] = useState<DentalServiceWithConsumables[]>([]);
  const [inventoryItems, setInventoryItems] = useState<DentalInventoryItem[]>([]);
  const [isFetchingServices, setIsFetchingServices] = useState(controlledServices === undefined);
  const [serviceOverrides, setServiceOverrides] = useState<Record<string, boolean>>({});
  const services = (controlledServices !== undefined ? controlledServices : fetchedServices).map(s =>
    serviceOverrides[s._id] !== undefined ? { ...s, isActive: serviceOverrides[s._id] } : s
  );
  const loading = controlledServices !== undefined ? false : isFetchingServices;
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  // Inline notice banner (replaces alert)
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<DentalServiceWithConsumables | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Inline 2-step delete state
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Consumable mapping picker state inside modal
  const [selectedInventoryId, setSelectedInventoryId] = useState('');
  const [selectedQtyPerProcedure, setSelectedQtyPerProcedure] = useState<number>(1);

  // Form State
  const [formData, setFormData] = useState<{
    name: string;
    category: string;
    code: string;
    description: string;
    durationMinutes: number;
    price: number;
    costPrice: number;
    commissionRate: number;
    isActive: boolean;
    isPopular: boolean;
    consumablesUsed: ServiceConsumableMapping[];
  }>({
    name: '',
    category: 'General & Consultation',
    code: '',
    description: '',
    durationMinutes: 30,
    price: 1000,
    costPrice: 100,
    commissionRate: 20,
    isActive: true,
    isPopular: false,
    consumablesUsed: []
  });

  const showNotice = useCallback((type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    setTimeout(() => {
      setNotice(prev => (prev?.text === text ? null : prev));
    }, 3600);
  }, []);

  const fetchServices = useCallback(async () => {
    setIsFetchingServices(true);
    try {
      const res = await apiClient('/api/dental/services');
      if (res && Array.isArray(res.services)) {
        setFetchedServices(res.services);
        setServiceOverrides({});
        onServicesChanged?.(res.services);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not fetch dental services';
      showNotice('error', msg);
    } finally {
      setIsFetchingServices(false);
    }
  }, [onServicesChanged, showNotice]);

  const fetchInventory = useCallback(async () => {
    try {
      const res = await apiClient(`/api/dental/inventory?branchId=${encodeURIComponent(activeBranchId)}`);
      if (res && Array.isArray(res.items)) {
        setInventoryItems(res.items);
      }
    } catch {
      // Keep current items cleanly if inventory fails silently
    }
  }, [activeBranchId]);

  useEffect(() => {
    if (controlledServices !== undefined) return;
    let active = true;
    apiClient('/api/dental/services')
      .then(res => {
        if (active && res && Array.isArray(res.services)) {
          setFetchedServices(res.services);
          setServiceOverrides({});
          onServicesChanged?.(res.services);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          const msg = err instanceof Error ? err.message : 'Could not fetch dental services';
          showNotice('error', msg);
        }
      })
      .finally(() => {
        if (active) setIsFetchingServices(false);
      });
    return () => {
      active = false;
    };
  }, [controlledServices, onServicesChanged, showNotice]);

  useEffect(() => {
    let active = true;
    apiClient(`/api/dental/inventory?branchId=${encodeURIComponent(activeBranchId)}`)
      .then(res => {
        if (active && res && Array.isArray(res.items)) {
          setInventoryItems(res.items);
        }
      })
      .catch(() => {
        // Keep current items cleanly if inventory fails silently
      });
    return () => {
      active = false;
    };
  }, [activeBranchId]);

  // Close sheet on Escape key
  useEffect(() => {
    if (!isModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isModalOpen]);

  const handleRefreshAll = async () => {
    await Promise.all([fetchServices(), fetchInventory()]);
    onRefresh?.();
  };

  const handleOpenAddModal = () => {
    setEditingService(null);
    setSelectedInventoryId('');
    setSelectedQtyPerProcedure(1);
    setFormData({
      name: '',
      category: 'General & Consultation',
      code: '',
      description: '',
      durationMinutes: 30,
      price: 1000,
      costPrice: 100,
      commissionRate: 20,
      isActive: true,
      isPopular: false,
      consumablesUsed: []
    });
    fetchInventory();
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (srv: DentalServiceWithConsumables) => {
    setEditingService(srv);
    setSelectedInventoryId('');
    setSelectedQtyPerProcedure(1);
    setFormData({
      name: srv.name,
      category: srv.category,
      code: srv.code || '',
      description: srv.description || '',
      durationMinutes: srv.durationMinutes,
      price: srv.price,
      costPrice: srv.costPrice || 0,
      commissionRate: srv.commissionRate ?? 15,
      isActive: srv.isActive,
      isPopular: !!srv.isPopular,
      consumablesUsed: Array.isArray(srv.consumablesUsed)
        ? srv.consumablesUsed.map(c => ({
            inventoryItemId: c.inventoryItemId,
            itemName: c.itemName,
            quantityPerProcedure: Number(c.quantityPerProcedure) || 1
          }))
        : []
    });
    fetchInventory();
    setIsModalOpen(true);
  };

  const handleAddConsumableMapping = () => {
    if (!selectedInventoryId) return;
    const invItem = inventoryItems.find(i => i._id === selectedInventoryId);
    if (!invItem) return;
    const qty = Math.max(0.1, Number(selectedQtyPerProcedure) || 1);

    setFormData(prev => {
      const exists = prev.consumablesUsed.some(c => c.inventoryItemId === invItem._id);
      if (exists) {
        return {
          ...prev,
          consumablesUsed: prev.consumablesUsed.map(c =>
            c.inventoryItemId === invItem._id
              ? { ...c, quantityPerProcedure: Number((c.quantityPerProcedure + qty).toFixed(2)) }
              : c
          )
        };
      }
      return {
        ...prev,
        consumablesUsed: [
          ...prev.consumablesUsed,
          {
            inventoryItemId: invItem._id,
            itemName: invItem.name,
            quantityPerProcedure: qty
          }
        ]
      };
    });
    setSelectedInventoryId('');
    setSelectedQtyPerProcedure(1);
  };

  const handleUpdateConsumableQty = (inventoryItemId: string, nextQty: number) => {
    setFormData(prev => ({
      ...prev,
      consumablesUsed: prev.consumablesUsed.map(c =>
        c.inventoryItemId === inventoryItemId
          ? { ...c, quantityPerProcedure: Math.max(0.1, Number(nextQty) || 1) }
          : c
      )
    }));
  };

  const handleRemoveConsumableMapping = (inventoryItemId: string) => {
    setFormData(prev => ({
      ...prev,
      consumablesUsed: prev.consumablesUsed.filter(c => c.inventoryItemId !== inventoryItemId)
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || formData.price < 0) return;

    setIsSubmitting(true);
    const payload = {
      name: formData.name.trim(),
      category: formData.category,
      code: formData.code.trim(),
      description: formData.description.trim(),
      durationMinutes: Number(formData.durationMinutes) || 30,
      price: Number(formData.price) || 0,
      costPrice: Number(formData.costPrice) || 0,
      commissionRate: Number(formData.commissionRate) || 0,
      isActive: formData.isActive,
      isPopular: formData.isPopular,
      consumablesUsed: formData.consumablesUsed.map(c => ({
        inventoryItemId: c.inventoryItemId,
        itemName: c.itemName,
        quantityPerProcedure: Number(c.quantityPerProcedure) || 1
      }))
    };

    try {
      if (editingService) {
        await apiClient(`/api/dental/services/${editingService._id}`, {
          method: 'PUT',
          body: JSON.stringify(payload)
        });
        showNotice('success', `Updated procedure "${payload.name}"`);
      } else {
        await apiClient('/api/dental/services', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        showNotice('success', `Created procedure "${payload.name}"`);
      }
      setIsModalOpen(false);
      await fetchServices();
      onRefresh?.();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error saving dental service';
      showNotice('error', msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteService = async (srv: DentalServiceWithConsumables) => {
    setDeletingId(srv._id);
    try {
      await apiClient(`/api/dental/services/${srv._id}`, {
        method: 'DELETE'
      });
      setConfirmDeleteId(null);
      showNotice('success', `Removed "${srv.name}" from catalog`);
      await fetchServices();
      onRefresh?.();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not delete service';
      showNotice('error', msg);
    } finally {
      setDeletingId(null);
    }
  };

  const handleToggleActive = async (srv: DentalServiceWithConsumables) => {
    try {
      const nextActive = !srv.isActive;
      await apiClient(`/api/dental/services/${srv._id}`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: nextActive })
      });
      setServiceOverrides(prev => ({ ...prev, [srv._id]: nextActive }));
      if (controlledServices === undefined) {
        const next = fetchedServices.map(item =>
          item._id === srv._id ? { ...item, isActive: nextActive } : item
        );
        setFetchedServices(next);
        onServicesChanged?.(next);
      }
      onRefresh?.();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not update status';
      showNotice('error', msg);
    }
  };

  const filteredServices = services.filter(srv => {
    const matchesCat = selectedCategory === 'All' || srv.category === selectedCategory;
    const q = searchQuery.toLowerCase().trim();
    const matchesSearch =
      !q ||
      srv.name.toLowerCase().includes(q) ||
      (srv.code && srv.code.toLowerCase().includes(q)) ||
      (srv.description && srv.description.toLowerCase().includes(q));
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

        {/* Top Banner / Actions Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#1C1C22] p-4 rounded-2xl border border-slate-200/80 dark:border-white/[0.08]">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <span>Dental Services and Treatment Catalog</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Configure clinical procedures, fee schedule, commissions, and consumable auto-deductions
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRefreshAll}
              className="p-2 rounded-xl border border-slate-200 dark:border-white/[0.1] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-600 dark:text-zinc-300 transition cursor-pointer"
              title="Refresh Services"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => setIsImportModalOpen(true)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/[0.12] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-700 dark:text-zinc-100 font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer"
              title="Import Price List from CSV"
            >
              <Upload className="w-3.5 h-3.5 text-teal-600" />
              <span>Import CSV</span>
            </button>

            <button
              type="button"
              onClick={handleOpenAddModal}
              className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Service</span>
            </button>
          </div>
        </div>

        {/* Filter and Search Bar */}
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between bg-white dark:bg-[#1C1C22] p-3 rounded-2xl border border-slate-200/80 dark:border-white/[0.08]">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search by procedure name, code, or keyword"
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#24242B] text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-teal-500"
            />
          </div>

          <div className="flex items-center gap-2">
            <select
              value={selectedCategory}
              onChange={e => setSelectedCategory(e.target.value)}
              className="px-3 py-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#24242B] text-slate-700 dark:text-zinc-200 cursor-pointer focus:outline-none"
            >
              <option value="All">All Categories</option>
              {DENTAL_SERVICE_CATEGORIES.filter(c => c !== 'All').map(cat => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Service Cards Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="p-4 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] space-y-3 animate-pulse"
              >
                <div className="h-4 bg-slate-200 dark:bg-[#24242B] rounded w-3/4" />
                <div className="h-3 bg-slate-100 dark:bg-[#24242B] rounded w-1/2" />
                <div className="h-8 bg-slate-100 dark:bg-[#24242B] rounded w-full" />
              </div>
            ))}
          </div>
        ) : filteredServices.length === 0 ? (
          <div className="bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/[0.08] py-12 px-4 text-center text-xs text-slate-500 dark:text-zinc-400">
            No dental services found matching your search.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {filteredServices.map(srv => {
              const consumables = Array.isArray(srv.consumablesUsed) ? srv.consumablesUsed : [];
              const consumablesCount = consumables.length;
              const isConfirmingDelete = confirmDeleteId === srv._id;

              return (
                <div
                  key={srv._id}
                  className="bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/[0.08] p-4 flex flex-col justify-between gap-3 transition hover:border-slate-300 dark:hover:border-white/[0.16]"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                            {srv.name}
                          </h3>
                          {srv.isPopular && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                              <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                              <span>Popular</span>
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                          {srv.category}
                          {srv.code ? ` · Code ${srv.code}` : ''}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleToggleActive(srv)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition cursor-pointer shrink-0 ${
                          srv.isActive
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                            : 'bg-slate-100 text-slate-500 dark:bg-[#24242B] dark:text-zinc-400'
                        }`}
                      >
                        {srv.isActive ? 'Active' : 'Disabled'}
                      </button>
                    </div>

                    {srv.description && (
                      <p className="text-xs text-slate-500 dark:text-zinc-400 line-clamp-2 leading-relaxed">
                        {srv.description}
                      </p>
                    )}

                    <div className="grid grid-cols-3 gap-2 pt-1">
                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#24242B]">
                        <span className="text-[11px] text-slate-500 dark:text-zinc-400 block">
                          Fee
                        </span>
                        <span className="text-sm font-semibold tabular-nums text-slate-900 dark:text-zinc-100">
                          ₹{srv.price.toLocaleString('en-IN')}
                        </span>
                      </div>

                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#24242B]">
                        <span className="text-[11px] text-slate-500 dark:text-zinc-400 block">
                          Duration
                        </span>
                        <span className="text-xs font-semibold tabular-nums text-slate-800 dark:text-zinc-200 inline-flex items-center gap-1 mt-0.5">
                          <Clock className="w-3 h-3 text-slate-400" />
                          <span>{srv.durationMinutes} min</span>
                        </span>
                      </div>

                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#24242B]">
                        <span className="text-[11px] text-slate-500 dark:text-zinc-400 block">
                          Commission
                        </span>
                        <span className="text-sm font-semibold tabular-nums text-teal-700 dark:text-teal-300">
                          {srv.commissionRate ?? 15}%
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Consumables Count & Actions Footer */}
                  <div className="pt-2.5 border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-between gap-2">
                    <div
                      className={`flex items-center gap-1.5 text-xs ${
                        consumablesCount > 0
                          ? 'text-teal-700 dark:text-teal-300 font-medium'
                          : 'text-slate-400 dark:text-zinc-500'
                      }`}
                    >
                      <Package className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {consumablesCount > 0
                          ? `${consumablesCount} consumable${consumablesCount === 1 ? '' : 's'} mapped`
                          : 'No consumables mapped'}
                      </span>
                    </div>

                    {isConfirmingDelete ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={deletingId === srv._id}
                          onClick={() => handleDeleteService(srv)}
                          className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {deletingId === srv._id ? 'Deleting...' : 'Confirm'}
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
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(srv)}
                          className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#24242B] text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-100 transition cursor-pointer"
                          title="Edit Service"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(srv._id)}
                          className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition cursor-pointer"
                          title="Delete Service"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Liquid Glass Create / Edit Service Floating Sheet (Zero Dark Scrim) */}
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
                className="bg-white/92 dark:bg-[#1C1C22]/92 backdrop-blur-2xl rounded-3xl border border-slate-200/90 dark:border-white/[0.12] max-w-xl w-full max-h-[90vh] flex flex-col shadow-[0_24px_60px_-12px_rgba(15,23,42,0.25)] dark:shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)] overflow-hidden"
              >
                <div className="px-5 py-4 shrink-0 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-teal-600 text-white flex items-center justify-center">
                      <Sparkles className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-sm text-slate-900 dark:text-zinc-100">
                        {editingService ? 'Edit Dental Service' : 'Add New Dental Service'}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-zinc-400">
                        Configure pricing, doctor commission, and auto-deducted clinical consumables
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

                <form onSubmit={handleSubmit} className="px-5 pb-5 overflow-y-auto space-y-3.5 flex-1">
                  <div>
                    <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                      Procedure / Service Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.name}
                      onChange={e => setFormData({ ...formData, name: e.target.value })}
                      placeholder="e.g. Single Sitting Root Canal Treatment"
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
                        onChange={e => setFormData({ ...formData, category: e.target.value })}
                        className={`${inputClass} cursor-pointer`}
                      >
                        {DENTAL_SERVICE_CATEGORIES.filter(c => c !== 'All').map(c => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        ADA Procedure Code
                      </label>
                      <input
                        type="text"
                        value={formData.code}
                        onChange={e => setFormData({ ...formData, code: e.target.value })}
                        placeholder="e.g. D3330"
                        className={`${inputClass} tabular-nums`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        Standard Fee (₹) *
                      </label>
                      <input
                        type="number"
                        required
                        min={0}
                        value={formData.price}
                        onChange={e => setFormData({ ...formData, price: Number(e.target.value) })}
                        className={`${inputClass} tabular-nums`}
                      />
                    </div>

                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        Duration (Minutes)
                      </label>
                      <input
                        type="number"
                        min={5}
                        step={5}
                        value={formData.durationMinutes}
                        onChange={e =>
                          setFormData({ ...formData, durationMinutes: Number(e.target.value) })
                        }
                        className={`${inputClass} tabular-nums`}
                      />
                    </div>

                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        Commission %
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={formData.commissionRate}
                        onChange={e =>
                          setFormData({ ...formData, commissionRate: Number(e.target.value) })
                        }
                        className={`${inputClass} tabular-nums`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                      Procedure Description
                    </label>
                    <textarea
                      rows={2}
                      value={formData.description}
                      onChange={e => setFormData({ ...formData, description: e.target.value })}
                      placeholder="Clinical protocol notes, warranty details, or inclusions"
                      className={`${inputClass} resize-none`}
                    />
                  </div>

                  {/* Consumables Auto-Deduction Mapping */}
                  <div className="p-3.5 rounded-2xl bg-slate-50/90 dark:bg-[#121216] border border-slate-200/80 dark:border-white/[0.08] space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <Package className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                        <span className="text-xs font-semibold text-slate-800 dark:text-zinc-100">
                          Consumables Auto-Deduction Mapping
                        </span>
                      </div>
                      <span className="text-[11px] tabular-nums text-slate-500 dark:text-zinc-400">
                        {formData.consumablesUsed.length} mapped
                      </span>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <select
                        value={selectedInventoryId}
                        onChange={e => setSelectedInventoryId(e.target.value)}
                        className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#24242B] text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-teal-500 cursor-pointer"
                      >
                        <option value="">Select inventory consumable</option>
                        {inventoryItems.map(item => (
                          <option key={item._id} value={item._id}>
                            {item.name} ({item.currentStock} {item.unit})
                          </option>
                        ))}
                      </select>

                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={0.1}
                          step="any"
                          value={selectedQtyPerProcedure}
                          onChange={e => setSelectedQtyPerProcedure(Number(e.target.value))}
                          className="w-20 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#24242B] text-xs tabular-nums text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-teal-500"
                          title="Quantity per procedure"
                        />
                        <button
                          type="button"
                          onClick={handleAddConsumableMapping}
                          disabled={!selectedInventoryId}
                          className="px-3 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-40 text-white text-xs font-semibold transition cursor-pointer shrink-0"
                        >
                          Add Item
                        </button>
                      </div>
                    </div>

                    {formData.consumablesUsed.length > 0 ? (
                      <div className="space-y-1.5 pt-1">
                        {formData.consumablesUsed.map(mapped => (
                          <div
                            key={mapped.inventoryItemId}
                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-[#1C1C22] border border-slate-200/70 dark:border-white/[0.08]"
                          >
                            <span className="text-xs font-medium text-slate-800 dark:text-zinc-200 truncate">
                              {mapped.itemName}
                            </span>
                            <div className="flex items-center gap-2 shrink-0">
                              <input
                                type="number"
                                min={0.1}
                                step="any"
                                value={mapped.quantityPerProcedure}
                                onChange={e =>
                                  handleUpdateConsumableQty(
                                    mapped.inventoryItemId,
                                    Number(e.target.value)
                                  )
                                }
                                className="w-16 px-2 py-1 rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#24242B] text-xs tabular-nums text-slate-900 dark:text-zinc-100 text-right focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => handleRemoveConsumableMapping(mapped.inventoryItemId)}
                                className="p-1 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                                title="Remove consumable"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                        Link consumables used per sitting to auto-deduct branch inventory when billed
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-5 pt-1">
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.isActive}
                        onChange={e => setFormData({ ...formData, isActive: e.target.checked })}
                        className="w-4 h-4 rounded accent-teal-600"
                      />
                      <span>Active in clinic booking menu</span>
                    </label>

                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.isPopular}
                        onChange={e => setFormData({ ...formData, isPopular: e.target.checked })}
                        className="w-4 h-4 rounded accent-amber-500"
                      />
                      <span>Highlight as popular treatment</span>
                    </label>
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
                      <span>{editingService ? 'Save Changes' : 'Create Service'}</span>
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
          entityType="services"
          branchId={activeBranchId}
          onImported={() => {
            handleRefreshAll();
          }}
        />
      </div>
    </MotionConfig>
  );
};
