'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Package,
  Search,
  Plus,
  RefreshCw,
  Download,
  AlertTriangle,
  CheckCircle2,
  X,
  Edit2,
  Trash2,
  SlidersHorizontal,
  ArrowLeft,
  ChevronRight,
  TrendingUp,
  Tag,
  Building,
  Sparkles,
  ArrowUpDown,
  Boxes,
  ShieldAlert,
  Archive,
  Layers,
  ShoppingBag,
  FlaskConical,
  PlusCircle,
  MinusCircle,
  RotateCcw,
  LayoutGrid,
  Table as TableIcon,
  Bell
} from 'lucide-react';
import { Tenant } from '@/types';
import { SalonProduct } from '@/types/salon';
import { apiClient } from '@/lib/api';

interface SalonInventoryViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  onNavigateToPOS?: () => void;
  onBack: () => void;
}

interface InventoryStats {
  totalProducts: number;
  retailCount: number;
  supplyCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  totalRetailValue: number;
  totalCostValue: number;
  potentialMargin: number;
}

export const SalonInventoryView: React.FC<SalonInventoryViewProps> = ({
  tenant,
  isDarkMode,
  onNavigateToPOS,
  onBack
}) => {
  // Data States
  const [products, setProducts] = useState<SalonProduct[]>([]);
  const [stats, setStats] = useState<InventoryStats | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Filters & View States
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'Retail' | 'Professional_Supply'>('all');
  const [selectedStockFilter, setSelectedStockFilter] = useState<'all' | 'low_stock' | 'out_of_stock' | 'in_stock'>('all');
  const [selectedBrand, setSelectedBrand] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');

  // Stock Alert Popover Dropdown State
  const [isAlertsOpen, setIsAlertsOpen] = useState<boolean>(false);
  const alertPopoverRef = useRef<HTMLDivElement>(null);

  // Modal States
  const [isProductModalOpen, setIsProductModalOpen] = useState<boolean>(false);
  const [editingProduct, setEditingProduct] = useState<SalonProduct | null>(null);
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState<boolean>(false);
  const [adjustTargetProduct, setAdjustTargetProduct] = useState<SalonProduct | null>(null);

  // Form States - Product Add/Edit
  const [productForm, setProductForm] = useState({
    name: '',
    sku: '',
    category: 'Retail' as 'Retail' | 'Professional_Supply',
    brand: 'Moroccanoil',
    volume: '250ml',
    stockLevel: 20,
    lowStockThreshold: 5,
    price: 1500,
    costPrice: 900,
    commissionRate: 10,
    description: ''
  });

  // Form States - Stock Adjust
  const [adjustMode, setAdjustMode] = useState<'add' | 'subtract' | 'set'>('add');
  const [adjustQuantity, setAdjustQuantity] = useState<number>(5);
  const [adjustReason, setAdjustReason] = useState<string>('Shipment Received / PO Restock');
  const [adjustNotes, setAdjustNotes] = useState<string>('');

  const tenantId = tenant?.id || 'tharo-demo';

  // Fetch Inventory and Stats
  const fetchInventory = async () => {
    setIsLoading(true);
    try {
      const [prodsRes, statsRes] = await Promise.all([
        apiClient<{ success: boolean; products: SalonProduct[] }>(`/api/salon/products?tenantId=${tenantId}`),
        apiClient<{ success: boolean; stats: InventoryStats }>(`/api/salon/inventory/stats?tenantId=${tenantId}`)
      ]);

      if (prodsRes && prodsRes.products) {
        setProducts(prodsRes.products);
      }
      if (statsRes && statsRes.stats) {
        setStats(statsRes.stats);
      }
    } catch (err: any) {
      console.error('[SalonInventoryView] Fetch error:', err);
      setStatusMessage({ type: 'error', text: 'Failed to load inventory. Please check server connection.' });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchInventory();
  }, [tenantId]);

  // Dismiss status message after 4s
  useEffect(() => {
    if (statusMessage) {
      const timer = setTimeout(() => setStatusMessage(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [statusMessage]);

  // Click-outside listener for Stock Alerts Popover
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (alertPopoverRef.current && !alertPopoverRef.current.contains(e.target as Node)) {
        setIsAlertsOpen(false);
      }
    };
    if (isAlertsOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isAlertsOpen]);

  // Unique Brands list for filter dropdown
  const uniqueBrands = useMemo(() => {
    const brandsSet = new Set<string>();
    products.forEach((p) => {
      if (p.brand) brandsSet.add(p.brand.trim());
    });
    return Array.from(brandsSet).sort();
  }, [products]);

  // Filtered Products
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      // Category filter
      if (selectedCategory !== 'all' && p.category !== selectedCategory) {
        return false;
      }

      // Stock status filter
      if (selectedStockFilter === 'low_stock') {
        if (!(p.stockLevel <= p.lowStockThreshold && p.stockLevel > 0)) return false;
      } else if (selectedStockFilter === 'out_of_stock') {
        if (p.stockLevel !== 0) return false;
      } else if (selectedStockFilter === 'in_stock') {
        if (p.stockLevel <= p.lowStockThreshold) return false;
      }

      // Brand filter
      if (selectedBrand !== 'all' && p.brand !== selectedBrand) {
        return false;
      }

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const nameMatch = p.name.toLowerCase().includes(q);
        const skuMatch = p.sku.toLowerCase().includes(q);
        const brandMatch = p.brand ? p.brand.toLowerCase().includes(q) : false;
        const volMatch = p.volume ? p.volume.toLowerCase().includes(q) : false;
        if (!nameMatch && !skuMatch && !brandMatch && !volMatch) {
          return false;
        }
      }

      return true;
    });
  }, [products, selectedCategory, selectedStockFilter, selectedBrand, searchQuery]);

  // Critical Low Stock / Out of Stock Items for the alert banner
  const criticalItems = useMemo(() => {
    return products.filter((p) => p.stockLevel <= p.lowStockThreshold);
  }, [products]);

  // Quick In-Line Stock Adjust (+ / -)
  const handleInlineStockAdjust = async (product: SalonProduct, delta: number, e: React.MouseEvent) => {
    e.stopPropagation();
    const newStock = Math.max(0, product.stockLevel + delta);
    if (newStock === product.stockLevel) return;

    // Optimistic UI update
    setProducts((prev) =>
      prev.map((item) => (item._id === product._id ? { ...item, stockLevel: newStock } : item))
    );

    try {
      await apiClient(`/api/salon/products/${product._id}/stock?tenantId=${tenantId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          delta,
          reason: delta > 0 ? 'Quick Restock (+1)' : 'Quick Consumption / Adjustment (-1)'
        })
      });
      // Refresh stats quietly
      const statsRes = await apiClient<{ success: boolean; stats: InventoryStats }>(`/api/salon/inventory/stats?tenantId=${tenantId}`);
      if (statsRes?.stats) setStats(statsRes.stats);
    } catch (err: any) {
      console.error('[SalonInventoryView] In-line adjust error:', err);
      // Revert on error
      fetchInventory();
      setStatusMessage({ type: 'error', text: 'Failed to update stock on server.' });
    }
  };

  // Open Create Modal
  const handleOpenCreateModal = () => {
    setEditingProduct(null);
    setProductForm({
      name: '',
      sku: `SKU-${Date.now().toString().slice(-6)}`,
      category: 'Retail',
      brand: 'Moroccanoil',
      volume: '250ml',
      stockLevel: 15,
      lowStockThreshold: 4,
      price: 1800,
      costPrice: 1100,
      commissionRate: 10,
      description: ''
    });
    setIsProductModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEditModal = (product: SalonProduct) => {
    setEditingProduct(product);
    setProductForm({
      name: product.name,
      sku: product.sku,
      category: product.category,
      brand: product.brand || '',
      volume: product.volume || '',
      stockLevel: product.stockLevel,
      lowStockThreshold: product.lowStockThreshold,
      price: product.price,
      costPrice: product.costPrice || 0,
      commissionRate: product.commissionRate !== undefined ? product.commissionRate : 10,
      description: product.description || ''
    });
    setIsProductModalOpen(true);
  };

  // Save Product (Create / Update)
  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productForm.name.trim() || !productForm.sku.trim()) {
      setStatusMessage({ type: 'error', text: 'Product name and SKU are required.' });
      return;
    }

    setActionLoading(true);
    try {
      if (editingProduct) {
        // Update
        const res = await apiClient<{ success: boolean; product: SalonProduct }>(
          `/api/salon/products/${editingProduct._id}?tenantId=${tenantId}`,
          {
            method: 'PUT',
            body: JSON.stringify(productForm)
          }
        );
        if (res && res.success) {
          setStatusMessage({ type: 'success', text: `Product "${productForm.name}" updated successfully.` });
        }
      } else {
        // Create
        const res = await apiClient<{ success: boolean; product: SalonProduct }>(
          `/api/salon/products?tenantId=${tenantId}`,
          {
            method: 'POST',
            body: JSON.stringify(productForm)
          }
        );
        if (res && res.success) {
          setStatusMessage({ type: 'success', text: `Product "${productForm.name}" added to inventory.` });
        }
      }

      setIsProductModalOpen(false);
      fetchInventory();
    } catch (err: any) {
      console.error('[SalonInventoryView] Save error:', err);
      setStatusMessage({ type: 'error', text: err.message || 'Failed to save product.' });
    } finally {
      setActionLoading(false);
    }
  };

  // Open Stock Adjust Modal
  const handleOpenAdjustModal = (product?: SalonProduct) => {
    setAdjustTargetProduct(product || products[0] || null);
    setAdjustMode('add');
    setAdjustQuantity(10);
    setAdjustReason('Shipment Received / PO Restock');
    setAdjustNotes('');
    setIsAdjustModalOpen(true);
  };

  // Submit Stock Adjustment Modal
  const handleSubmitStockAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTargetProduct) return;

    setActionLoading(true);
    try {
      let payload: any = {
        reason: adjustReason,
        notes: adjustNotes
      };

      if (adjustMode === 'set') {
        payload.newStockLevel = Math.max(0, adjustQuantity);
      } else if (adjustMode === 'add') {
        payload.delta = Math.abs(adjustQuantity);
      } else {
        payload.delta = -Math.abs(adjustQuantity);
      }

      const res = await apiClient<{ success: boolean; product: SalonProduct }>(
        `/api/salon/products/${adjustTargetProduct._id}/stock?tenantId=${tenantId}`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload)
        }
      );

      if (res && res.success) {
        setStatusMessage({
          type: 'success',
          text: `Stock for "${adjustTargetProduct.name}" adjusted successfully.`
        });
        setIsAdjustModalOpen(false);
        fetchInventory();
      }
    } catch (err: any) {
      console.error('[SalonInventoryView] Stock adjustment error:', err);
      setStatusMessage({ type: 'error', text: err.message || 'Failed to adjust stock.' });
    } finally {
      setActionLoading(false);
    }
  };

  // Delete / Deactivate Product
  const handleDeleteProduct = async (product: SalonProduct, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm(`Are you sure you want to remove "${product.name}" from active inventory?`)) {
      return;
    }

    setActionLoading(true);
    try {
      await apiClient(`/api/salon/products/${product._id}?tenantId=${tenantId}`, {
        method: 'DELETE'
      });
      setStatusMessage({ type: 'success', text: `Product "${product.name}" deactivated.` });
      fetchInventory();
    } catch (err: any) {
      console.error('[SalonInventoryView] Delete error:', err);
      setStatusMessage({ type: 'error', text: 'Failed to deactivate product.' });
    } finally {
      setActionLoading(false);
    }
  };

  // Export Inventory CSV
  const handleExportCSV = () => {
    if (!products.length) return;

    const headers = [
      'SKU',
      'Product Name',
      'Brand',
      'Category',
      'Volume',
      'Current Stock',
      'Reorder Threshold',
      'Stock Status',
      'Unit Cost (INR)',
      'Retail Price (INR)',
      'Commission Rate (%)',
      'Total Cost Valuation (INR)',
      'Total Retail Valuation (INR)'
    ];

    const rows = products.map((p) => {
      let statusStr = 'Healthy';
      if (p.stockLevel === 0) statusStr = 'Out of Stock';
      else if (p.stockLevel <= p.lowStockThreshold) statusStr = 'Low Stock Alert';

      const totalCostVal = (p.stockLevel || 0) * (p.costPrice || 0);
      const totalRetailVal = p.category === 'Retail' ? (p.stockLevel || 0) * (p.price || 0) : 0;

      return [
        `"${p.sku}"`,
        `"${p.name.replace(/"/g, '""')}"`,
        `"${(p.brand || '').replace(/"/g, '""')}"`,
        `"${p.category}"`,
        `"${p.volume || ''}"`,
        p.stockLevel,
        p.lowStockThreshold,
        `"${statusStr}"`,
        p.costPrice || 0,
        p.price || 0,
        p.commissionRate || 0,
        totalCostVal,
        totalRetailVal
      ];
    });

    const csvContent =
      'data:text/csv;charset=utf-8,\uFEFF' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    const today = new Date().toISOString().split('T')[0];
    link.setAttribute('download', `tharo_salon_inventory_${today}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-slate-50 dark:bg-[#0a0f1d] text-slate-900 dark:text-slate-100 font-sans">
      {/* ─────────────────────────────────────────────────────────────────────────────
          1. TOP ACTION & NAVIGATION HEADER
         ───────────────────────────────────────────────────────────────────────────── */}
      <header className="shrink-0 px-6 py-4 bg-white dark:bg-[#0f172a] border-b border-slate-200/80 dark:border-slate-800 shadow-2xs">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer shadow-2xs"
              title="Return to Salon Dashboard"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/80 flex items-center justify-center text-teal-600 dark:text-teal-400 shadow-2xs">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                  Inventory & Product Stock
                </h1>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-teal-100 dark:bg-teal-950/80 text-teal-700 dark:text-teal-300 border border-teal-200/60 dark:border-teal-800/60">
                  Module 7 • Retail & Backbar
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Track retail resale merchandise, backbar consumable supplies, low-stock reorder thresholds & cost valuations.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={fetchInventory}
              disabled={isLoading}
              className="px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700/60 transition shadow-2xs cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              title="Refresh inventory"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-teal-500' : ''}`} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={handleExportCSV}
              disabled={products.length === 0}
              className="px-3 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700/60 transition shadow-2xs cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              title="Export Stock Report to CSV"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={() => handleOpenAdjustModal()}
              className="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 transition shadow-2xs cursor-pointer flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <span>Stock Adjust</span>
            </button>

            {/* Stock Alerts Button with iOS / WhatsApp Style Badge & Dropdown Popover */}
            <div className="relative" ref={alertPopoverRef}>
              <button
                type="button"
                onClick={() => setIsAlertsOpen(!isAlertsOpen)}
                className={`relative px-3 py-2 rounded-xl text-xs font-semibold border transition shadow-2xs cursor-pointer flex items-center gap-1.5 ${
                  criticalItems.length > 0
                    ? isAlertsOpen
                      ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-700'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-rose-50/50 dark:hover:bg-slate-700/60'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700/60'
                }`}
                title="Stock Alerts & Low-Stock Notifications"
                aria-expanded={isAlertsOpen}
                aria-haspopup="true"
              >
                <Bell className={`w-3.5 h-3.5 ${criticalItems.length > 0 ? 'text-rose-500' : 'text-slate-500'}`} />
                <span>Stock Alerts</span>

                {/* WhatsApp / iOS Style Notification Badge */}
                {criticalItems.length > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center shadow-xs ring-2 ring-white dark:ring-[#0f172a] animate-pulse">
                    {criticalItems.length > 99 ? '99+' : criticalItems.length}
                  </span>
                )}
              </button>

              {/* Popover Dropdown Panel */}
              {isAlertsOpen && (
                <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/90 dark:border-slate-800 shadow-2xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                  {/* Popover Header */}
                  <div className="px-4 py-3 bg-slate-50/90 dark:bg-slate-900/90 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-rose-100 dark:bg-rose-950/80 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                        <AlertTriangle className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <span>Low Stock Alerts</span>
                          <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-rose-600 text-white">
                            {criticalItems.length}
                          </span>
                        </h4>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">
                          Items at or below reorder threshold
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsAlertsOpen(false)}
                      className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Short-Form List of Low-Stock Products */}
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70 p-1">
                    {criticalItems.length === 0 ? (
                      <div className="py-8 text-center px-4">
                        <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2 opacity-80" />
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                          All stocks healthy!
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          No items are below minimum reorder thresholds.
                        </p>
                      </div>
                    ) : (
                      criticalItems.map((item) => {
                        const isOutOfStock = item.stockLevel === 0;
                        return (
                          <div
                            key={item._id}
                            className="p-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/50 transition flex items-center justify-between gap-3 group"
                          >
                            <div className="flex items-start gap-2.5 min-w-0">
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 mt-1.5 ${
                                  isOutOfStock
                                    ? 'bg-rose-500 ring-4 ring-rose-500/20'
                                    : 'bg-amber-500 ring-4 ring-amber-500/20'
                                }`}
                              />
                              <div className="min-w-0">
                                <h5 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                  {item.name}
                                </h5>
                                <div className="flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                                  <span className="font-mono text-slate-600 dark:text-slate-300">
                                    {item.sku}
                                  </span>
                                  <span>•</span>
                                  <span>{item.brand || 'Professional'}</span>
                                  <span>•</span>
                                  <span
                                    className={`font-semibold ${
                                      isOutOfStock
                                        ? 'text-rose-600 dark:text-rose-400'
                                        : 'text-amber-600 dark:text-amber-400'
                                    }`}
                                  >
                                    {isOutOfStock
                                      ? 'Out of stock'
                                      : `${item.stockLevel} left (min ${item.lowStockThreshold})`}
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* Quick Restock Action Button */}
                            <button
                              type="button"
                              onClick={(e) => {
                                handleInlineStockAdjust(item, 5, e);
                              }}
                              className="shrink-0 px-2 py-1 rounded-lg text-[10px] font-bold bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800/80 hover:bg-teal-600 hover:text-white transition shadow-2xs cursor-pointer"
                              title="Instantly restock +5 units"
                            >
                              +5 Stock
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Popover Footer */}
                  {criticalItems.length > 0 && (
                    <div className="p-2.5 bg-slate-50/70 dark:bg-slate-900/60 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedStockFilter('low_stock');
                          setIsAlertsOpen(false);
                        }}
                        className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-teal-600 dark:hover:text-teal-400 cursor-pointer"
                      >
                        Filter in catalog →
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsAlertsOpen(false);
                          handleOpenAdjustModal(criticalItems[0]);
                        }}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-600 hover:bg-amber-700 text-white transition shadow-2xs cursor-pointer"
                      >
                        Restock Modal
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {onNavigateToPOS && (
              <button
                type="button"
                onClick={onNavigateToPOS}
                className="px-3 py-2 rounded-xl text-xs font-semibold bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 border border-violet-200/80 dark:border-violet-800 hover:bg-violet-100 dark:hover:bg-violet-900/60 transition shadow-2xs cursor-pointer flex items-center gap-1.5"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>Open POS</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleOpenCreateModal}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white shadow-2xs transition cursor-pointer flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Add Product</span>
            </button>
          </div>
        </div>
      </header>

      {/* Status Toast / Alert */}
      {statusMessage && (
        <div
          className={`shrink-0 px-6 py-2.5 text-xs font-medium flex items-center justify-between transition-all ${
            statusMessage.type === 'success'
              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-b border-emerald-500/20'
              : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-b border-rose-500/20'
          }`}
        >
          <div className="flex items-center gap-2">
            {statusMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{statusMessage.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="p-1 hover:opacity-75 transition cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────────────────
          2. SCROLLABLE MAIN CONTENT AREA
         ───────────────────────────────────────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
        {/* ── KPI PULSE CARDS ──────────────────────────────────────────────── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Total SKUs */}
          <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs relative overflow-hidden flex flex-col justify-between">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Total Active Inventory
                </span>
                <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
                  {stats ? stats.totalProducts : products.length}{' '}
                  <span className="text-xs font-normal text-slate-500">SKUs</span>
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/80 flex items-center justify-center text-teal-600 dark:text-teal-400">
                <Boxes className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300">
                <ShoppingBag className="w-3 h-3 text-violet-500" />
                {stats ? stats.retailCount : 10} Retail
              </span>
              <span>•</span>
              <span className="flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300">
                <FlaskConical className="w-3 h-3 text-amber-500" />
                {stats ? stats.supplyCount : 6} Backbar
              </span>
            </div>
          </div>

          {/* Card 2: Retail Stock Value */}
          <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs relative overflow-hidden flex flex-col justify-between">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Retail Value (M.R.P.)
                </span>
                <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
                  ₹{stats ? stats.totalRetailValue.toLocaleString('en-IN') : '2,68,400'}
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-violet-50 dark:bg-violet-950/60 border border-violet-200/80 dark:border-violet-800/80 flex items-center justify-center text-violet-600 dark:text-violet-400">
                <TrendingUp className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>Potential Margin:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                ₹{stats ? stats.potentialMargin.toLocaleString('en-IN') : '8,370'}
              </span>
            </div>
          </div>

          {/* Card 3: Total Cost Valuation */}
          <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs relative overflow-hidden flex flex-col justify-between">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Total Purchase Cost
                </span>
                <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
                  ₹{stats ? stats.totalCostValue.toLocaleString('en-IN') : '2,60,030'}
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200/80 dark:border-sky-800/80 flex items-center justify-center text-sky-600 dark:text-sky-400">
                <Archive className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>Capital Tied in Stock</span>
              <span className="text-sky-600 dark:text-sky-400 font-semibold">Asset Value</span>
            </div>
          </div>

          {/* Card 4: Low Stock & Critical Alerts */}
          <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs relative overflow-hidden flex flex-col justify-between">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Stock Health Alerts
                </span>
                <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1 flex items-center gap-2">
                  <span className="text-amber-600 dark:text-amber-400">
                    {stats ? stats.lowStockCount : 3} Low
                  </span>
                  {(stats?.outOfStockCount || 0) > 0 && (
                    <span className="text-xs px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-950/80 text-rose-600 dark:text-rose-400 font-bold border border-rose-200 dark:border-rose-800">
                      {stats ? stats.outOfStockCount : 1} Out
                    </span>
                  )}
                </div>
              </div>
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                  (stats?.lowStockCount || 0) > 0
                    ? 'bg-amber-50 dark:bg-amber-950/60 border border-amber-200/80 dark:border-amber-800/80 text-amber-600 dark:text-amber-400 animate-pulse'
                    : 'bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/80 text-emerald-600 dark:text-emerald-400'
                }`}
              >
                <ShieldAlert className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px]">
              <span className="text-slate-500 dark:text-slate-400">Action Required:</span>
              <button
                type="button"
                onClick={() => setIsAlertsOpen(true)}
                className="font-bold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
              >
                Review Items →
              </button>
            </div>
          </div>
        </div>



        {/* ── FILTER & SEARCH TOOLBAR ───────────────────────────────────────── */}
        <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search products by Name, SKU code, Brand, or Volume..."
                className="w-full pl-9 pr-8 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Brand Dropdown */}
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
                Brand:
              </span>
              <select
                value={selectedBrand}
                onChange={(e) => setSelectedBrand(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500/40 cursor-pointer"
              >
                <option value="all">All Brands ({uniqueBrands.length})</option>
                {uniqueBrands.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>

              {/* View Mode Toggle */}
              <div className="flex items-center rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 border border-slate-200/80 dark:border-slate-700 ml-1">
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={`p-1.5 rounded-lg text-xs transition cursor-pointer ${
                    viewMode === 'table'
                      ? 'bg-white dark:bg-slate-900 text-teal-600 dark:text-teal-400 shadow-2xs font-bold'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800'
                  }`}
                  title="Table View"
                >
                  <TableIcon className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  className={`p-1.5 rounded-lg text-xs transition cursor-pointer ${
                    viewMode === 'grid'
                      ? 'bg-white dark:bg-slate-900 text-teal-600 dark:text-teal-400 shadow-2xs font-bold'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800'
                  }`}
                  title="Grid Cards View"
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Category & Status Filter Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800/80">
            {/* Category Tabs */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  selectedCategory === 'all'
                    ? 'bg-teal-600 text-white shadow-2xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                All Inventory ({products.length})
              </button>
              <button
                type="button"
                onClick={() => setSelectedCategory('Retail')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                  selectedCategory === 'Retail'
                    ? 'bg-violet-600 text-white shadow-2xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>Retail Resale ({stats?.retailCount ?? 10})</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedCategory('Professional_Supply')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                  selectedCategory === 'Professional_Supply'
                    ? 'bg-amber-600 text-white shadow-2xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <FlaskConical className="w-3.5 h-3.5" />
                <span>Backbar Supplies ({stats?.supplyCount ?? 6})</span>
              </button>
            </div>

            {/* Stock Level Filter Pills */}
            <div className="flex items-center gap-1 text-[11px]">
              <span className="text-slate-400 mr-1">Status:</span>
              <button
                type="button"
                onClick={() => setSelectedStockFilter('all')}
                className={`px-2.5 py-1 rounded-lg font-medium transition cursor-pointer ${
                  selectedStockFilter === 'all'
                    ? 'bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900 font-bold'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setSelectedStockFilter('low_stock')}
                className={`px-2.5 py-1 rounded-lg font-medium transition cursor-pointer flex items-center gap-1 ${
                  selectedStockFilter === 'low_stock'
                    ? 'bg-amber-500 text-white font-bold'
                    : 'text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                }`}
              >
                <AlertTriangle className="w-3 h-3" />
                <span>Low ({stats?.lowStockCount ?? 3})</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedStockFilter('out_of_stock')}
                className={`px-2.5 py-1 rounded-lg font-medium transition cursor-pointer flex items-center gap-1 ${
                  selectedStockFilter === 'out_of_stock'
                    ? 'bg-rose-500 text-white font-bold'
                    : 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                }`}
              >
                <span>Out ({stats?.outOfStockCount ?? 1})</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedStockFilter('in_stock')}
                className={`px-2.5 py-1 rounded-lg font-medium transition cursor-pointer ${
                  selectedStockFilter === 'in_stock'
                    ? 'bg-emerald-600 text-white font-bold'
                    : 'text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                }`}
              >
                Healthy
              </button>
            </div>
          </div>
        </div>

        {/* ── PRODUCTS LIST / GRID DISPLAY ─────────────────────────────────── */}
        {isLoading ? (
          <div className="p-12 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col items-center justify-center text-center">
            <RefreshCw className="w-8 h-8 text-teal-500 animate-spin mb-3" />
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              Loading inventory catalog and stock metrics...
            </p>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="p-12 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col items-center justify-center text-center">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mb-3">
              <Package className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
              No products found
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mt-1">
              No inventory products matched your active filters or search query. Try clearing filters or adding a new product.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('all');
                setSelectedStockFilter('all');
                setSelectedBrand('all');
              }}
              className="mt-4 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer shadow-2xs"
            >
              Reset All Filters
            </button>
          </div>
        ) : viewMode === 'table' ? (
          /* ── TABLE VIEW ─────────────────────────────────────────────────── */
          <div className="rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    <th className="py-3 px-4">Product & Brand</th>
                    <th className="py-3 px-4">SKU / Volume</th>
                    <th className="py-3 px-4">Channel</th>
                    <th className="py-3 px-4">Stock Level</th>
                    <th className="py-3 px-4">Min. Threshold</th>
                    <th className="py-3 px-4">Retail Price</th>
                    <th className="py-3 px-4">Cost Price</th>
                    <th className="py-3 px-4 text-center">Quick Adjust</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                  {filteredProducts.map((p) => {
                    const isOutOfStock = p.stockLevel === 0;
                    const isLowStock = p.stockLevel > 0 && p.stockLevel <= p.lowStockThreshold;
                    const maxStockBar = Math.max(30, p.lowStockThreshold * 3);
                    const stockPercentage = Math.min(100, Math.round((p.stockLevel / maxStockBar) * 100));

                    return (
                      <tr
                        key={p._id}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition group"
                      >
                        {/* Product & Brand */}
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <span>{p.name}</span>
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="font-medium text-slate-700 dark:text-slate-300">
                              {p.brand || 'Tharo Professional'}
                            </span>
                            {p.description && (
                              <span className="truncate max-w-[200px]" title={p.description}>
                                • {p.description}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* SKU & Volume */}
                        <td className="py-3.5 px-4">
                          <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                            {p.sku}
                          </span>
                          {p.volume && (
                            <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                              {p.volume}
                            </span>
                          )}
                        </td>

                        {/* Category / Channel */}
                        <td className="py-3.5 px-4">
                          {p.category === 'Retail' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 border border-violet-200/80 dark:border-violet-800/80">
                              <ShoppingBag className="w-3 h-3" />
                              Retail Resale
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/80">
                              <FlaskConical className="w-3 h-3" />
                              Backbar Supply
                            </span>
                          )}
                        </td>

                        {/* Stock Level with Progress Bar */}
                        <td className="py-3.5 px-4 min-w-[150px]">
                          <div className="flex items-center justify-between text-xs mb-1">
                            <span
                              className={`font-extrabold ${
                                isOutOfStock
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : isLowStock
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-slate-900 dark:text-white'
                              }`}
                            >
                              {p.stockLevel} units
                            </span>
                            {isOutOfStock ? (
                              <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400 uppercase">
                                Out of Stock
                              </span>
                            ) : isLowStock ? (
                              <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 uppercase">
                                Low Stock
                              </span>
                            ) : (
                              <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 uppercase">
                                Healthy
                              </span>
                            )}
                          </div>
                          {/* Visual stock bar */}
                          <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                isOutOfStock
                                  ? 'bg-rose-500 w-full'
                                  : isLowStock
                                  ? 'bg-amber-500'
                                  : 'bg-teal-500'
                              }`}
                              style={{ width: `${Math.max(5, stockPercentage)}%` }}
                            />
                          </div>
                        </td>

                        {/* Low Stock Threshold */}
                        <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400 text-xs">
                          Min. {p.lowStockThreshold} units
                        </td>

                        {/* Retail Selling Price */}
                        <td className="py-3.5 px-4 font-bold text-slate-900 dark:text-white">
                          {p.category === 'Retail' ? (
                            <div>
                              <span>₹{p.price.toLocaleString('en-IN')}</span>
                              {p.commissionRate ? (
                                <span className="block text-[10px] font-normal text-violet-600 dark:text-violet-400">
                                  {p.commissionRate}% comm.
                                </span>
                              ) : null}
                            </div>
                          ) : (
                            <span className="text-slate-400 text-xs italic">In-Salon Use</span>
                          )}
                        </td>

                        {/* Purchase Cost Price */}
                        <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">
                          <div>
                            <span>₹{p.costPrice ? p.costPrice.toLocaleString('en-IN') : 0}</span>
                            {p.category === 'Retail' && p.price > (p.costPrice || 0) && (
                              <span className="block text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                                +₹{(p.price - (p.costPrice || 0)).toLocaleString('en-IN')} margin
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Quick Adjust Buttons */}
                        <td className="py-3.5 px-4 text-center">
                          <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5 border border-slate-200 dark:border-slate-700">
                            <button
                              type="button"
                              onClick={(e) => handleInlineStockAdjust(p, -1, e)}
                              disabled={p.stockLevel <= 0}
                              className="p-1 rounded text-slate-600 dark:text-slate-400 hover:text-rose-600 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer transition"
                              title="Deduct 1 unit"
                            >
                              <MinusCircle className="w-3.5 h-3.5" />
                            </button>
                            <span className="px-1 text-[11px] font-bold text-slate-700 dark:text-slate-300 min-w-[20px] text-center">
                              {p.stockLevel}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => handleInlineStockAdjust(p, 1, e)}
                              className="p-1 rounded text-slate-600 dark:text-slate-400 hover:text-teal-600 hover:bg-white dark:hover:bg-slate-700 cursor-pointer transition"
                              title="Add 1 unit"
                            >
                              <PlusCircle className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>

                        {/* Actions */}
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenAdjustModal(p)}
                              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-teal-600 transition cursor-pointer"
                              title="Adjust Stock & Log Reason"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenEditModal(p)}
                              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-blue-600 transition cursor-pointer"
                              title="Edit Product"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => handleDeleteProduct(p, e)}
                              className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 hover:text-rose-600 transition cursor-pointer"
                              title="Deactivate Product"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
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
        ) : (
          /* ── GRID CARDS VIEW ────────────────────────────────────────────── */
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredProducts.map((p) => {
              const isOutOfStock = p.stockLevel === 0;
              const isLowStock = p.stockLevel > 0 && p.stockLevel <= p.lowStockThreshold;

              return (
                <div
                  key={p._id}
                  className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs hover:border-teal-500/50 transition flex flex-col justify-between group"
                >
                  <div>
                    {/* Top Badges */}
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                        {p.sku}
                      </span>
                      {p.category === 'Retail' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 border border-violet-200/80 dark:border-violet-800/80">
                          <ShoppingBag className="w-2.5 h-2.5" />
                          Retail
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/80">
                          <FlaskConical className="w-2.5 h-2.5" />
                          Backbar
                        </span>
                      )}
                    </div>

                    {/* Product Name & Brand */}
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2 leading-snug">
                      {p.name}
                    </h4>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        {p.brand}
                      </span>
                      {p.volume && <span>• {p.volume}</span>}
                    </div>

                    {/* Price & Margin Pill */}
                    <div className="mt-3 flex items-baseline justify-between">
                      {p.category === 'Retail' ? (
                        <div>
                          <span className="text-base font-extrabold text-slate-900 dark:text-white">
                            ₹{p.price.toLocaleString('en-IN')}
                          </span>
                          <span className="text-[10px] text-slate-400 ml-1.5">
                            Cost: ₹{p.costPrice}
                          </span>
                        </div>
                      ) : (
                        <div>
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                            Backbar Supply
                          </span>
                          <span className="text-[10px] text-slate-400 ml-1.5">
                            Cost: ₹{p.costPrice}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Stock Status Pill */}
                    <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            isOutOfStock
                              ? 'bg-rose-500'
                              : isLowStock
                              ? 'bg-amber-500 animate-pulse'
                              : 'bg-emerald-500'
                          }`}
                        />
                        <span
                          className={`text-xs font-extrabold ${
                            isOutOfStock
                              ? 'text-rose-600 dark:text-rose-400'
                              : isLowStock
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {p.stockLevel} units
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-400">
                        Min. {p.lowStockThreshold}
                      </span>
                    </div>
                  </div>

                  {/* Card Bottom In-Line Adjusters */}
                  <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5 border border-slate-200 dark:border-slate-700">
                      <button
                        type="button"
                        onClick={(e) => handleInlineStockAdjust(p, -1, e)}
                        disabled={p.stockLevel <= 0}
                        className="p-1 rounded text-slate-600 dark:text-slate-400 hover:text-rose-600 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer transition"
                        title="Deduct 1"
                      >
                        <MinusCircle className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-300">
                        {p.stockLevel}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => handleInlineStockAdjust(p, 1, e)}
                        className="p-1 rounded text-slate-600 dark:text-slate-400 hover:text-teal-600 hover:bg-white dark:hover:bg-slate-700 cursor-pointer transition"
                        title="Add 1"
                      >
                        <PlusCircle className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleOpenEditModal(p)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                        title="Edit Details"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenAdjustModal(p)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-teal-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                        title="Stock Adjust"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ─────────────────────────────────────────────────────────────────────────────
          3. ADD / EDIT PRODUCT MODAL
         ───────────────────────────────────────────────────────────────────────────── */}
      {isProductModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="relative w-full max-w-xl rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-8">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-teal-600 dark:text-teal-400 flex items-center justify-center">
                  <Package className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {editingProduct ? 'Edit Inventory Product' : 'Add New Inventory Product'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Configure SKU, pricing, category channel, and reorder thresholds.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsProductModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body Form */}
            <form onSubmit={handleSaveProduct} className="p-6 space-y-4">
              {/* Product Name */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Product Name *
                </label>
                <input
                  type="text"
                  required
                  value={productForm.name}
                  onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                  placeholder="e.g. Kérastase Bain Satin Hydrating Shampoo (250ml)"
                  className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                />
              </div>

              {/* Category & Channel Selection */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Channel / Category *
                  </label>
                  <select
                    value={productForm.category}
                    onChange={(e) =>
                      setProductForm({
                        ...productForm,
                        category: e.target.value as 'Retail' | 'Professional_Supply'
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 cursor-pointer"
                  >
                    <option value="Retail">🛍️ Retail Resale (Sold to Clients)</option>
                    <option value="Professional_Supply">🧴 Professional Backbar (In-Salon Use)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Brand / Manufacturer
                  </label>
                  <input
                    type="text"
                    value={productForm.brand}
                    onChange={(e) => setProductForm({ ...productForm, brand: e.target.value })}
                    placeholder="e.g. Moroccanoil, Olaplex, L'Oréal"
                    className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                  />
                </div>
              </div>

              {/* SKU & Volume */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      SKU Code *
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setProductForm({
                          ...productForm,
                          sku: `SKU-${Date.now().toString().slice(-6)}`
                        })
                      }
                      className="text-[10px] font-semibold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                    >
                      Generate SKU
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    value={productForm.sku}
                    onChange={(e) => setProductForm({ ...productForm, sku: e.target.value })}
                    placeholder="e.g. KER-SAT-250"
                    className="w-full font-mono px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Package Volume / Unit
                  </label>
                  <input
                    type="text"
                    value={productForm.volume}
                    onChange={(e) => setProductForm({ ...productForm, volume: e.target.value })}
                    placeholder="e.g. 100ml, 250ml, 12 Pcs, 500g"
                    className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                  />
                </div>
              </div>

              {/* Stock Level & Threshold */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Current Stock Level
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={productForm.stockLevel}
                    onChange={(e) =>
                      setProductForm({ ...productForm, stockLevel: parseInt(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Low Stock Alert Threshold
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={productForm.lowStockThreshold}
                    onChange={(e) =>
                      setProductForm({
                        ...productForm,
                        lowStockThreshold: parseInt(e.target.value) || 0
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                  />
                </div>
              </div>

              {/* Pricing: Retail Selling Price, Cost Price, Commission */}
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Selling Price (₹) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={productForm.price}
                    onChange={(e) =>
                      setProductForm({ ...productForm, price: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Cost Price (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={productForm.costPrice}
                    onChange={(e) =>
                      setProductForm({ ...productForm, costPrice: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Staff Commission (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={productForm.commissionRate}
                    onChange={(e) =>
                      setProductForm({
                        ...productForm,
                        commissionRate: parseFloat(e.target.value) || 0
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                  />
                </div>
              </div>

              {/* Description */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Product Description & Usage Guidelines
                </label>
                <textarea
                  rows={2}
                  value={productForm.description}
                  onChange={(e) => setProductForm({ ...productForm, description: e.target.value })}
                  placeholder="e.g. Infused with antioxidant-rich argan oil and vitamins. Ideal for damaged locks."
                  className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                />
              </div>

              {/* Modal Footer Actions */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsProductModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white shadow-2xs transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  {actionLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : null}
                  <span>{editingProduct ? 'Save Changes' : 'Add to Inventory'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────────────────
          4. STOCK ADJUSTMENT MODAL
         ───────────────────────────────────────────────────────────────────────────── */}
      {isAdjustModalOpen && adjustTargetProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="relative w-full max-w-md rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-8">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <RotateCcw className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Stock Adjustment
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Log inventory restocks, backbar usage, or physical audit counts.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAdjustModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitStockAdjustment} className="p-6 space-y-4">
              {/* Product Target Preview */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Select Product
                </label>
                <select
                  value={adjustTargetProduct._id}
                  onChange={(e) => {
                    const found = products.find((p) => p._id === e.target.value);
                    if (found) setAdjustTargetProduct(found);
                  }}
                  className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 cursor-pointer font-medium"
                >
                  {products.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.name} ({p.sku}) — Current: {p.stockLevel} units
                    </option>
                  ))}
                </select>
              </div>

              {/* Adjustment Mode Selection */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Adjustment Type
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setAdjustMode('add');
                      setAdjustReason('Shipment Received / PO Restock');
                    }}
                    className={`p-2 rounded-xl text-xs font-bold transition flex flex-col items-center gap-1 cursor-pointer ${
                      adjustMode === 'add'
                        ? 'bg-teal-600 text-white shadow-2xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    <PlusCircle className="w-4 h-4" />
                    <span>Restock (+)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setAdjustMode('subtract');
                      setAdjustReason('Backbar Service Consumption');
                    }}
                    className={`p-2 rounded-xl text-xs font-bold transition flex flex-col items-center gap-1 cursor-pointer ${
                      adjustMode === 'subtract'
                        ? 'bg-amber-600 text-white shadow-2xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    <MinusCircle className="w-4 h-4" />
                    <span>Deduct (-)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setAdjustMode('set');
                      setAdjustReason('Physical Inventory Audit Correction');
                    }}
                    className={`p-2 rounded-xl text-xs font-bold transition flex flex-col items-center gap-1 cursor-pointer ${
                      adjustMode === 'set'
                        ? 'bg-violet-600 text-white shadow-2xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    <Boxes className="w-4 h-4" />
                    <span>Set Exact (=)</span>
                  </button>
                </div>
              </div>

              {/* Quantity Input with Live Preview */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {adjustMode === 'set' ? 'New Exact Stock Level' : 'Quantity to Adjust'}
                </label>
                <input
                  type="number"
                  min="0"
                  required
                  value={adjustQuantity}
                  onChange={(e) => setAdjustQuantity(parseInt(e.target.value) || 0)}
                  className="w-full px-3 py-2 rounded-xl text-sm font-bold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                />

                {/* Calculation Preview Banner */}
                <div className="mt-2 p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400">Resulting Stock Level:</span>
                  <span className="font-extrabold text-teal-600 dark:text-teal-400 text-sm">
                    {adjustMode === 'set'
                      ? adjustQuantity
                      : adjustMode === 'add'
                      ? adjustTargetProduct.stockLevel + adjustQuantity
                      : Math.max(0, adjustTargetProduct.stockLevel - adjustQuantity)}{' '}
                    units
                  </span>
                </div>
              </div>

              {/* Reason Selector */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Adjustment Reason
                </label>
                <select
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 cursor-pointer"
                >
                  <option value="Shipment Received / PO Restock">📦 Shipment Received / PO Restock</option>
                  <option value="Backbar Service Consumption">🧴 Backbar Service Consumption</option>
                  <option value="Damaged / Broken / Spilled">⚠️ Damaged / Broken / Spilled</option>
                  <option value="Expired / Past Shelf Life">⏳ Expired / Past Shelf Life</option>
                  <option value="Physical Inventory Audit Correction">📋 Physical Inventory Audit Correction</option>
                  <option value="Client Return / Exchange">🔄 Client Return / Exchange</option>
                </select>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Optional Notes / PO Reference
                </label>
                <input
                  type="text"
                  value={adjustNotes}
                  onChange={(e) => setAdjustNotes(e.target.value)}
                  placeholder="e.g. PO-8891 from Moroccanoil India"
                  className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                />
              </div>

              {/* Footer */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsAdjustModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white shadow-2xs transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  {actionLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : null}
                  <span>Confirm Adjustment</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default SalonInventoryView;
