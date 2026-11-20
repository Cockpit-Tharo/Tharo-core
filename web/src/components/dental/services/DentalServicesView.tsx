'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import { Tenant } from '@/types';
import { DentalInventoryItem, DentalService } from '@/types/dental';
import { useBranch } from '@/context/BranchContext';
import { apiClient } from '@/lib/api';
import { BulkCsvImporterModal } from '../migration/BulkCsvImporterModal';
import {
  TAB_SPRING,
  DENTAL_INPUT_CLASS,
  DENTAL_CHECKBOX_CLASS,
  downloadCsvFile
} from '../shared/DentalMotionAndUI';
import { DentalSplitInspector } from '../shared/DentalInspectorContext';
import { DentalActionMenu } from '../shared/DentalActionPopover';
import { DentalSelect } from '../shared/DentalSelect';
import {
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
  Upload,
  Download,
  LayoutGrid,
  Table2,
  Power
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
  const services = controlledServices !== undefined ? controlledServices : fetchedServices;
  const loading = controlledServices !== undefined ? false : isFetchingServices;

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');

  // Inline notice banner
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Split Inspector & CSV Import Modal State
  const [isInspectorOpen, setIsInspectorOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<DentalServiceWithConsumables | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Consumable mapping picker state inside inspector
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
      const res = await apiClient(
        `/api/dental/inventory?branchId=${encodeURIComponent(activeBranchId)}`
      );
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
        // Keep current items cleanly
      });
    return () => {
      active = false;
    };
  }, [activeBranchId]);

  const syncAfterMutation = useCallback(async () => {
    if (onRefresh) {
      onRefresh();
    } else {
      await fetchServices();
    }
  }, [onRefresh, fetchServices]);

  const handleOpenAddInspector = () => {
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
    setIsInspectorOpen(true);
  };

  const handleOpenEditInspector = (srv: DentalServiceWithConsumables) => {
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
      isPopular: Boolean(srv.isPopular),
      consumablesUsed: Array.isArray(srv.consumablesUsed)
        ? srv.consumablesUsed.map(c => ({
            inventoryItemId: c.inventoryItemId,
            itemName: c.itemName,
            quantityPerProcedure: Number(c.quantityPerProcedure) || 1
          }))
        : []
    });
    fetchInventory();
    setIsInspectorOpen(true);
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
      costPrice: Math.max(0, Number(formData.costPrice) || 0),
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
      setIsInspectorOpen(false);
      await syncAfterMutation();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error saving dental service';
      showNotice('error', msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteService = async (srv: DentalServiceWithConsumables) => {
    try {
      await apiClient(`/api/dental/services/${srv._id}`, {
        method: 'DELETE'
      });
      if (editingService?._id === srv._id) {
        setIsInspectorOpen(false);
      }
      showNotice('success', `Removed "${srv.name}" from catalog`);
      await syncAfterMutation();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not delete service';
      showNotice('error', msg);
    }
  };

  const handleToggleActive = async (srv: DentalServiceWithConsumables) => {
    try {
      const nextActive = !srv.isActive;
      await apiClient(`/api/dental/services/${srv._id}`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: nextActive })
      });
      if (controlledServices !== undefined) {
        const next = controlledServices.map(item =>
          item._id === srv._id ? { ...item, isActive: nextActive } : item
        );
        onServicesChanged?.(next);
      } else {
        const next = fetchedServices.map(item =>
          item._id === srv._id ? { ...item, isActive: nextActive } : item
        );
        setFetchedServices(next);
        onServicesChanged?.(next);
      }
      showNotice('success', `${srv.name} marked ${nextActive ? 'active' : 'disabled'}`);
      if (onRefresh) {
        onRefresh();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not update status';
      showNotice('error', msg);
    }
  };

  const handleExportCsv = () => {
    if (services.length === 0) return;
    const headers = [
      'Procedure Name',
      'Category',
      'Code',
      'Duration (min)',
      'Fee (INR)',
      'Cost Price (INR)',
      'Commission %',
      'Consumables Mapped',
      'Status',
      'Popular'
    ];
    const rows = services.map(srv => [
      srv.name,
      srv.category,
      srv.code || '',
      srv.durationMinutes,
      srv.price,
      srv.costPrice ?? 0,
      srv.commissionRate ?? 15,
      Array.isArray(srv.consumablesUsed)
        ? srv.consumablesUsed.map(c => `${c.itemName} (${c.quantityPerProcedure})`).join('; ')
        : '',
      srv.isActive ? 'Active' : 'Disabled',
      srv.isPopular ? 'Yes' : 'No'
    ]);
    downloadCsvFile(
      `dental_services_catalog_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
    showNotice('success', `Exported ${services.length} services to CSV`);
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

  const hasFilters = Boolean(searchQuery.trim() || selectedCategory !== 'All');

  const inputClass = DENTAL_INPUT_CLASS;

  const renderServiceCardsGrid = () => (
    <div className="grid grid-cols-1 @[560px]:grid-cols-2 @[920px]:grid-cols-3 gap-3">
      {filteredServices.map(srv => {
        const consumables = Array.isArray(srv.consumablesUsed) ? srv.consumablesUsed : [];
        const consumablesCount = consumables.length;
        const isSelected = isInspectorOpen && editingService?._id === srv._id;

        return (
          <div
            key={srv._id}
            onClick={() => handleOpenEditInspector(srv)}
            className={`bg-white dark:bg-[#1C1C22] rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-colors cursor-pointer ${
              isSelected
                ? 'border-slate-400 dark:border-white/30 bg-slate-50/60 dark:bg-white/[0.04]'
                : 'border-slate-200/80 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/[0.16]'
            }`}
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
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
                    {srv.code ? ` · ${srv.code}` : ''}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                      srv.isActive
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-400 dark:text-zinc-500'
                    }`}
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    <span>{srv.isActive ? 'Active' : 'Disabled'}</span>
                  </span>

                  <DentalActionMenu
                    ariaLabel={`Actions for ${srv.name}`}
                    items={[
                      {
                        id: 'edit',
                        label: 'Edit Service',
                        icon: <Edit2 className="w-3.5 h-3.5" />,
                        onClick: () => handleOpenEditInspector(srv)
                      },
                      {
                        id: 'toggle',
                        label: srv.isActive ? 'Disable Service' : 'Activate Service',
                        icon: <Power className="w-3.5 h-3.5" />,
                        onClick: () => handleToggleActive(srv)
                      },
                      {
                        id: 'delete',
                        label: 'Delete Service',
                        icon: <Trash2 className="w-3.5 h-3.5" />,
                        variant: 'danger',
                        requireConfirm: true,
                        confirmLabel: 'Confirm Delete',
                        onClick: () => handleDeleteService(srv)
                      }
                    ]}
                  />
                </div>
              </div>

              {srv.description && (
                <p className="text-xs text-slate-500 dark:text-zinc-400 line-clamp-2 leading-relaxed">
                  {srv.description}
                </p>
              )}

              {/* Flattened Aligned Key-Value Typography */}
              <div className="grid grid-cols-3 gap-3 pt-1">
                <div>
                  <span className="text-[11px] text-slate-500 dark:text-zinc-400 block">
                    Fee
                  </span>
                  <span className="text-sm font-semibold tabular-nums text-slate-900 dark:text-zinc-100">
                    ₹{srv.price.toLocaleString('en-IN')}
                  </span>
                  {(srv.costPrice ?? 0) > 0 && (
                    <span className="text-[11px] tabular-nums text-slate-400 dark:text-zinc-500 block">
                      Cost ₹{Number(srv.costPrice).toLocaleString('en-IN')}
                    </span>
                  )}
                </div>

                <div>
                  <span className="text-[11px] text-slate-500 dark:text-zinc-400 block">
                    Duration
                  </span>
                  <span className="text-xs font-semibold tabular-nums text-slate-800 dark:text-zinc-200 inline-flex items-center gap-1 mt-0.5">
                    <Clock className="w-3 h-3 text-slate-400" />
                    <span>{srv.durationMinutes} min</span>
                  </span>
                </div>

                <div>
                  <span className="text-[11px] text-slate-500 dark:text-zinc-400 block">
                    Commission
                  </span>
                  <span className="text-sm font-semibold tabular-nums text-teal-700 dark:text-teal-300">
                    {srv.commissionRate ?? 15}%
                  </span>
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-between gap-2 text-xs">
              <div
                className={`flex items-center gap-1.5 ${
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
            </div>
          </div>
        );
      })}
    </div>
  );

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

          {/* Consolidated Top Toolbar */}
          <div className="flex flex-col @[940px]:flex-row @[940px]:items-center justify-between gap-3 bg-white dark:bg-[#1C1C22] p-3.5 rounded-2xl border border-slate-200/80 dark:border-white/[0.08]">
            <div className="flex flex-col @[640px]:flex-row @[640px]:items-center gap-2.5 flex-1 min-w-0">
              <div className="flex flex-col @[460px]:flex-row @[460px]:items-center gap-2 flex-1 min-w-0">
                <div className="relative flex-1 min-w-[160px] @[640px]:max-w-sm">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="Search by procedure name, code, or keyword"
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200/90 dark:border-white/12 bg-slate-50/90 dark:bg-[#24242B] text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none transition-[border-color,box-shadow]"
                  />
                </div>

                <DentalSelect
                  value={selectedCategory}
                  onChange={setSelectedCategory}
                  ariaLabel="Filter services by category"
                  searchable={false}
                  minMenuWidth={190}
                  className="w-full @[460px]:w-auto min-w-[155px]"
                  options={[
                    { value: 'All', label: 'All Categories' },
                    ...DENTAL_SERVICE_CATEGORIES.filter(c => c !== 'All').map(cat => ({
                      value: cat,
                      label: cat
                    }))
                  ]}
                />
              </div>

              <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#121216] border border-slate-200/70 dark:border-white/[0.08] max-w-full overflow-x-auto scrollbar-none shrink-0 self-start @[640px]:self-auto">
                {(
                  [
                    { id: 'cards', label: 'Cards', Icon: LayoutGrid },
                    { id: 'table', label: 'Table', Icon: Table2 }
                  ] as const
                ).map(({ id, label, Icon }) => {
                  const active = viewMode === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setViewMode(id)}
                      className={`relative px-2.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'text-slate-900 dark:text-white'
                          : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="services-view-toggle"
                          transition={TAB_SPRING}
                          className="absolute inset-0 rounded-lg bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 shadow-xs"
                        />
                      )}
                      <Icon className="w-3.5 h-3.5 relative z-10 shrink-0" />
                      <span className="relative z-10">{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={services.length === 0}
                className="hidden @[840px]:inline-flex px-3 py-2 rounded-xl border border-slate-200 dark:border-white/[0.12] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-700 dark:text-zinc-100 font-semibold text-xs items-center gap-1.5 transition cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                <span>Export CSV</span>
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
                  ariaLabel="Services catalog tools"
                  buttonClassName="w-8 h-8 rounded-xl bg-white dark:bg-[#1C1C22]"
                  items={[
                    {
                      id: 'import-csv',
                      label: 'Import CSV',
                      icon: <Upload className="w-3.5 h-3.5" />,
                      onClick: () => setIsImportModalOpen(true)
                    },
                    {
                      id: 'export-csv',
                      label: 'Export CSV',
                      icon: <Download className="w-3.5 h-3.5" />,
                      disabled: services.length === 0,
                      onClick: handleExportCsv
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
                <span>Add Service</span>
              </button>
            </div>
          </div>

          {/* Service Cards or Table */}
          {loading ? (
            <div className="grid grid-cols-1 @[560px]:grid-cols-2 @[920px]:grid-cols-3 gap-3">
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
            <div className="bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/[0.08] py-12 px-4 text-center space-y-3">
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                {hasFilters
                  ? 'No dental services match your current search or category filter'
                  : 'No dental services configured in the catalog yet'}
              </p>
              {hasFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategory('All');
                  }}
                  className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/[0.12] hover:bg-slate-50 dark:hover:bg-[#24242B] text-xs font-semibold text-teal-700 dark:text-teal-300 cursor-pointer"
                >
                  Reset Search & Filters
                </button>
              )}
            </div>
          ) : viewMode === 'cards' ? (
            renderServiceCardsGrid()
          ) : (
            <>
              <div className="@[560px]:hidden">{renderServiceCardsGrid()}</div>

              <div className="hidden @[560px]:block bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/[0.08] overflow-hidden">
                <div className="overflow-x-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-[#24242B] border-b border-slate-100 dark:border-white/[0.06] text-slate-500 dark:text-zinc-400 text-xs font-semibold">
                      <tr>
                        <th className="py-3 px-3 @[780px]:px-4 font-semibold">Procedure</th>
                        <th className="py-3 px-3 @[780px]:px-4 font-semibold">Category</th>
                        <th className="py-3 px-3 @[780px]:px-4 font-semibold whitespace-nowrap">Fee & Cost</th>
                        <th className="hidden @[780px]:table-cell py-3 px-3 @[960px]:px-4 font-semibold whitespace-nowrap">Duration</th>
                        <th className="hidden @[880px]:table-cell py-3 px-3 @[960px]:px-4 font-semibold whitespace-nowrap">Commission</th>
                        <th className="hidden @[960px]:table-cell py-3 px-4 font-semibold whitespace-nowrap">Consumables</th>
                        <th className="hidden @[680px]:table-cell py-3 px-3 @[880px]:px-4 font-semibold whitespace-nowrap">Status</th>
                        <th className="py-3 pr-4 pl-2 text-right font-semibold whitespace-nowrap">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] text-slate-700 dark:text-zinc-300">
                      {filteredServices.map(srv => {
                        const consumablesCount = Array.isArray(srv.consumablesUsed)
                          ? srv.consumablesUsed.length
                          : 0;
                        const isSelected = isInspectorOpen && editingService?._id === srv._id;

                        return (
                          <tr
                            key={srv._id}
                            onClick={() => handleOpenEditInspector(srv)}
                            className={`transition cursor-pointer ${
                              isSelected
                                ? 'bg-teal-50/50 dark:bg-teal-950/20'
                                : 'hover:bg-slate-50/60 dark:hover:bg-[#24242B]/60'
                            }`}
                          >
                            <td className="py-3 px-3 @[780px]:px-4 min-w-0 max-w-[200px] @[880px]:max-w-none">
                              <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-zinc-100">
                                <span className="truncate">{srv.name}</span>
                                {srv.isPopular && (
                                  <Star className="w-3 h-3 fill-amber-500 text-amber-500 shrink-0" />
                                )}
                              </div>
                              {srv.code && (
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5 truncate">
                                  {srv.code}
                                </div>
                              )}
                              <div className="@[960px]:hidden text-[11px] text-slate-400 dark:text-zinc-500 mt-0.5 tabular-nums truncate">
                                <span className="@[680px]:hidden">
                                  {srv.isActive ? 'Active' : 'Disabled'}
                                  <span className="@[780px]:hidden"> · </span>
                                </span>
                                <span className="@[780px]:hidden">
                                  {srv.durationMinutes} min
                                  <span className="@[880px]:hidden"> · </span>
                                </span>
                                <span className="@[880px]:hidden">
                                  {srv.commissionRate ?? 15}% comm
                                  {consumablesCount > 0 ? ' · ' : ''}
                                </span>
                                {consumablesCount > 0 && (
                                  <span>
                                    {consumablesCount} consumable{consumablesCount === 1 ? '' : 's'}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-3 @[780px]:px-4 text-slate-600 dark:text-zinc-300">
                              {srv.category}
                            </td>
                            <td className="py-3 px-3 @[780px]:px-4 tabular-nums whitespace-nowrap">
                              <div className="font-semibold text-slate-900 dark:text-zinc-100">
                                ₹{srv.price.toLocaleString('en-IN')}
                              </div>
                              {(srv.costPrice ?? 0) > 0 && (
                                <div className="text-[11px] text-slate-400 dark:text-zinc-500">
                                  Cost ₹{Number(srv.costPrice).toLocaleString('en-IN')}
                                </div>
                              )}
                            </td>
                            <td className="hidden @[780px]:table-cell py-3 px-3 @[960px]:px-4 tabular-nums whitespace-nowrap">
                              {srv.durationMinutes} min
                            </td>
                            <td className="hidden @[880px]:table-cell py-3 px-3 @[960px]:px-4 tabular-nums font-semibold text-teal-700 dark:text-teal-300 whitespace-nowrap">
                              {srv.commissionRate ?? 15}%
                            </td>
                            <td className="hidden @[960px]:table-cell py-3 px-4 text-slate-500 dark:text-zinc-400 whitespace-nowrap">
                              {consumablesCount > 0 ? `${consumablesCount} mapped` : 'None'}
                            </td>
                            <td className="hidden @[680px]:table-cell py-3 px-3 @[880px]:px-4 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 font-semibold text-[11px] ${
                                  srv.isActive
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-slate-400 dark:text-zinc-500'
                                }`}
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>{srv.isActive ? 'Active' : 'Disabled'}</span>
                              </span>
                            </td>
                            <td className="py-3 pr-4 pl-2 text-right whitespace-nowrap">
                              <div className="inline-flex justify-end">
                                <DentalActionMenu
                                  ariaLabel={`Actions for ${srv.name}`}
                                  items={[
                                    {
                                      id: 'edit',
                                      label: 'Edit Service',
                                      icon: <Edit2 className="w-3.5 h-3.5" />,
                                      onClick: () => handleOpenEditInspector(srv)
                                    },
                                    {
                                      id: 'toggle',
                                      label: srv.isActive ? 'Disable Service' : 'Activate Service',
                                      icon: <Power className="w-3.5 h-3.5" />,
                                      onClick: () => handleToggleActive(srv)
                                    },
                                    {
                                      id: 'delete',
                                      label: 'Delete Service',
                                      icon: <Trash2 className="w-3.5 h-3.5" />,
                                      variant: 'danger',
                                      requireConfirm: true,
                                      confirmLabel: 'Confirm Delete',
                                      onClick: () => handleDeleteService(srv)
                                    }
                                  ]}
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
            </>
          )}
          </div>
        </div>

        {/* Non-blocking Split Inspector for Create / Edit Service */}
        <DentalSplitInspector
          isOpen={isInspectorOpen}
          onClose={() => setIsInspectorOpen(false)}
          title={editingService ? 'Edit Dental Service' : 'Add New Dental Service'}
          subtitle={
            editingService
              ? editingService.name
              : 'Configure pricing, cost, commission, and clinical consumables'
          }
          panelKey={editingService ? `service-${editingService._id}` : 'service-new'}
          footer={
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsInspectorOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] text-xs text-slate-600 dark:text-zinc-300 font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="dental-service-form"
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
          }
        >
          <form id="dental-service-form" onSubmit={handleSubmit} className="space-y-3.5">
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
                <DentalSelect
                  value={formData.category}
                  onChange={val => setFormData({ ...formData, category: val })}
                  searchable={false}
                  className="w-full"
                  options={DENTAL_SERVICE_CATEGORIES.filter(c => c !== 'All').map(c => ({
                    value: c,
                    label: c
                  }))}
                />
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

            <div className="grid grid-cols-2 gap-3">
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
                  Cost Price (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={formData.costPrice}
                  onChange={e => setFormData({ ...formData, costPrice: Number(e.target.value) })}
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
                    Consumables Auto-Deduction
                  </span>
                </div>
                <span className="text-[11px] tabular-nums text-slate-500 dark:text-zinc-400">
                  {formData.consumablesUsed.length} mapped
                </span>
              </div>

              <div className="flex flex-col gap-2">
                <DentalSelect
                  value={selectedInventoryId}
                  onChange={setSelectedInventoryId}
                  searchable
                  searchPlaceholder="Search inventory consumable"
                  placeholder="Select inventory consumable"
                  emptyText="No consumables found"
                  className="w-full"
                  triggerClassName="bg-white dark:bg-[#24242B]"
                  options={inventoryItems.map(item => ({
                    value: item._id,
                    label: item.name,
                    sublabel: `${item.currentStock} ${item.unit}`
                  }))}
                />

                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0.1}
                    step="any"
                    value={selectedQtyPerProcedure}
                    onChange={e => setSelectedQtyPerProcedure(Number(e.target.value))}
                    className="w-24 px-2.5 py-2 rounded-xl border border-slate-200/90 dark:border-white/12 bg-white dark:bg-[#24242B] text-xs tabular-nums text-slate-900 dark:text-zinc-100 focus:outline-none transition-[border-color,box-shadow]"
                    title="Quantity per procedure"
                  />
                  <button
                    type="button"
                    onClick={handleAddConsumableMapping}
                    disabled={!selectedInventoryId}
                    className="flex-1 px-3 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-40 text-white text-xs font-semibold transition cursor-pointer"
                  >
                    Add Consumable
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

            <div className="flex flex-col gap-2.5 pt-1">
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.isActive}
                  onChange={e => setFormData({ ...formData, isActive: e.target.checked })}
                  className={DENTAL_CHECKBOX_CLASS}
                />
                <span>Active in clinic booking menu</span>
              </label>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.isPopular}
                  onChange={e => setFormData({ ...formData, isPopular: e.target.checked })}
                  className={DENTAL_CHECKBOX_CLASS}
                />
                <span>Highlight as popular treatment</span>
              </label>
            </div>
          </form>
        </DentalSplitInspector>

        {/* Bulk CSV Importer Modal */}
        <BulkCsvImporterModal
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          entityType="services"
          branchId={activeBranchId}
          onImported={() => {
            syncAfterMutation();
          }}
        />
      </div>
    </MotionConfig>
  );
};
