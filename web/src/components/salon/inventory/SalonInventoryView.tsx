'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import {
  Bell,
  ClipboardCheck,
  Download,
  FlaskConical,
  LayoutGrid,
  List,
  Package,
  PanelLeftClose,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Tag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { Tenant } from '@/types';
import {
  SalonInventorySettings,
  SalonInventoryStats,
  SalonProduct,
  SalonPurchaseOrder,
  SalonPurchaseOrderStatus,
  SalonServiceConsumable,
  SalonServiceRecipeSummary,
  SalonStockAudit,
  SalonStockAuditEntry,
  SalonStockMovementRecord,
  SalonSupplier,
} from '@/types/salon';
import { apiClient } from '@/lib/api';
import { SalonKpiCard, SalonKpiStrip } from '../shared/SalonKpiStrip';
import {
  MicroCapsuleBars,
  MicroGradientRing,
  MicroProportionalTrack,
} from '@/components/widgets/SalonBentoCharts';
import {
  SALON_STANDARD_GRID_BREAKPOINTS,
  SalonAdaptiveFilterDrawer,
  SalonFilterDisclosureSection,
  SalonFiltersToggleButton,
  SalonListPagination,
  SalonToolbarBar,
  SalonToolbarOverflowActionItem,
  SalonToolbarOverflowMenu,
  SalonToolbarPrimaryButton,
  SalonToolbarSearch,
  SalonViewMode,
  paginateSalonItems,
  useSalonDynamicPageSize,
  useSalonFilterController,
} from '../shared/SalonToolbarPrimitives';
import { SalonSegmentedControl } from '../shared/SalonSegmentedControl';
import { SalonSplitInspector } from '../shared/SalonSplitInspector';
import { SalonDatePicker } from '../shared/SalonDatePicker';
import { SalonConfirmDialog, SalonNoticeToast } from '../shared/SalonConfirmPopover';
import { TahoeAnchoredPopover } from '@/components/shared/TahoeAnchoredPopover';
import {
  SalonAtlasFilterSection,
  appendAtlasViewOption,
  useSalonAnchorPage,
  useSalonAtlasReturnPulse,
  useSalonGridZoomGesture,
} from '../shared/SalonSemanticAtlas';
import { InventoryCatalogView } from './InventoryCatalogView';
import { InventoryOrdersView } from './InventoryOrdersView';
import { InventoryUsageView } from './InventoryUsageView';
import { InventoryAuditView } from './InventoryAuditView';
import {
  AuditScopeValue,
  BulkUpdateDrawer,
  BulkUpdatePayload,
  CategoryManagerDrawer,
  CreatePoPayload,
  GrnReceivePayload,
  ProductFormDrawer,
  ProductFormPayload,
  ProductInspectorDrawer,
  PurchaseOrderFormDrawer,
  PurchaseOrderInspectorDrawer,
  ServiceRecipeDrawer,
  StaffOption,
  StartAuditDrawer,
  StockAdjustDrawer,
  StockAdjustPayload,
  SupplierFormDrawer,
  SupplierFormPayload,
  UsageLogDrawer,
  UsageLogPayload,
} from './InventoryDrawers';
import {
  DEFAULT_INVENTORY_CATEGORIES,
  exportRowsToCsv,
  formatInr,
  formatShortDate,
  getExpiryMeta,
  getStockVisualMeta,
} from './inventoryHelpers';

interface SalonInventoryViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  onNavigateToPOS?: (product?: SalonProduct) => void;
  onNavigateToExpenses?: () => void;
  onBack?: () => void;
  showKpiWidgets?: boolean;
}

type InventorySubPage = 'catalog' | 'orders' | 'usage' | 'audit';
type CatalogSortMode = 'name' | 'stock_asc' | 'value_desc' | 'expiry_asc';
type DatePeriodPreset = 'all' | 'this_month' | 'last_30d' | 'fy_2025_26' | 'fy_2026_27' | 'custom';

type ActiveDrawer =
  | null
  | { kind: 'product_inspect'; productId: string }
  | { kind: 'product_create' }
  | { kind: 'product_edit'; product: SalonProduct }
  | { kind: 'stock_adjust'; product: SalonProduct }
  | { kind: 'po_create'; supplierId?: string; products?: SalonProduct[] }
  | { kind: 'po_inspect'; orderId: string; receiveMode?: boolean }
  | { kind: 'supplier_form'; supplier?: SalonSupplier | null }
  | { kind: 'usage_log' }
  | { kind: 'recipe_edit'; recipe: SalonServiceRecipeSummary }
  | { kind: 'audit_start' }
  | { kind: 'bulk_update' }
  | { kind: 'categories' };

interface ConfirmState {
  title: string;
  description: string;
  confirmLabel: string;
  tone: 'danger' | 'primary';
  anchorEl?: HTMLElement | null;
  action: () => Promise<void>;
}

const EMPTY_STATS: SalonInventoryStats = {
  totalProducts: 0,
  retailCount: 0,
  supplyCount: 0,
  lowStockCount: 0,
  outOfStockCount: 0,
  totalRetailValue: 0,
  totalCostValue: 0,
  retailCostValue: 0,
  backbarCostValue: 0,
  potentialMargin: 0,
  retailMarginPct: 0,
  expiringSoonCount: 0,
  expiredCount: 0,
  pendingPoCount: 0,
  onOrderUnitsTotal: 0,
  onOrderUnitsMap: {},
  shrinkage30dValue: 0,
  lastAuditDate: null,
};

const CATALOG_GRID_BREAKPOINTS = SALON_STANDARD_GRID_BREAKPOINTS;

function computeDateRange(
  preset: DatePeriodPreset,
  customStart: string,
  customEnd: string
): { startMs: number | null; endMs: number | null } {
  const now = new Date();
  if (preset === 'all') return { startMs: null, endMs: null };
  if (preset === 'this_month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    return { startMs: start, endMs: now.getTime() };
  }
  if (preset === 'last_30d') {
    return { startMs: now.getTime() - 30 * 24 * 60 * 60 * 1000, endMs: now.getTime() };
  }
  if (preset === 'fy_2025_26') {
    return {
      startMs: new Date('2025-04-01T00:00:00').getTime(),
      endMs: new Date('2026-03-31T23:59:59').getTime(),
    };
  }
  if (preset === 'fy_2026_27') {
    return {
      startMs: new Date('2026-04-01T00:00:00').getTime(),
      endMs: new Date('2027-03-31T23:59:59').getTime(),
    };
  }
  const startMs = customStart ? new Date(`${customStart}T00:00:00`).getTime() : null;
  const endMs = customEnd ? new Date(`${customEnd}T23:59:59`).getTime() : null;
  return { startMs, endMs };
}

function getDatePeriodLabel(preset: DatePeriodPreset): string {
  switch (preset) {
    case 'this_month':
      return 'This Month';
    case 'last_30d':
      return 'Last 30 Days';
    case 'fy_2025_26':
      return 'FY 2025–26';
    case 'fy_2026_27':
      return 'FY 2026–27';
    case 'custom':
      return 'Custom Range';
    default:
      return 'All Time';
  }
}

export const SalonInventoryView: React.FC<SalonInventoryViewProps> = ({
  tenant,
  onNavigateToPOS,
  showKpiWidgets = true,
}) => {
  // ── Core Domain State ──────────────────────────────────────────────────────
  const [activeSubPage, setActiveSubPage] = useState<InventorySubPage>('catalog');
  const [ordersSection, setOrdersSection] = useState<'purchase_orders' | 'suppliers'>('purchase_orders');
  const [usageSection, setUsageSection] = useState<'ledger' | 'recipes'>('ledger');
  const [viewMode, setViewMode] = useState<SalonViewMode>('table');

  const [products, setProducts] = useState<SalonProduct[]>([]);
  const [stats, setStats] = useState<SalonInventoryStats>(EMPTY_STATS);
  const [settings, setSettings] = useState<SalonInventorySettings | null>(null);
  const [suppliers, setSuppliers] = useState<SalonSupplier[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<SalonPurchaseOrder[]>([]);
  const [movements, setMovements] = useState<SalonStockMovementRecord[]>([]);
  const [recipes, setRecipes] = useState<SalonServiceRecipeSummary[]>([]);
  const [audits, setAudits] = useState<SalonStockAudit[]>([]);
  const [staffList, setStaffList] = useState<StaffOption[]>([]);

  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // ── Active Drawer, Inspector & Selection State ─────────────────────────────
  const [drawer, setDrawer] = useState<ActiveDrawer>(null);
  const [inspectedMovements, setInspectedMovements] = useState<SalonStockMovementRecord[]>([]);
  const [inspectedMovementsLoading, setInspectedMovementsLoading] = useState(false);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [activeAuditId, setActiveAuditId] = useState<string | null>(null);
  const [watchlistOpen, setWatchlistOpen] = useState(false);
  const [watchlistAnchorEl, setWatchlistAnchorEl] = useState<HTMLElement | null>(null);
  const [referenceNowMs, setReferenceNowMs] = useState<number>(() => Date.now());

  // ── Feedback & Confirmation State ──────────────────────────────────────────
  const [notice, setNotice] = useState<{ id?: string; message: string; tone?: 'info' | 'success' | 'error' } | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // ── Filters, Search & Sort State ───────────────────────────────────────────
  const [searchQuery, setSearchQuery] = useState('');
  const [datePreset, setDatePreset] = useState<DatePeriodPreset>('all');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [channelFilter, setChannelFilter] = useState<'all' | 'Retail' | 'Professional_Supply'>('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'healthy' | 'low' | 'out' | 'expiring_soon' | 'expired'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [supplierFilter, setSupplierFilter] = useState<string>('all');
  const [sortMode, setSortMode] = useState<CatalogSortMode>('name');
  const [poStatusFilter, setPoStatusFilter] = useState<'all' | SalonPurchaseOrderStatus>('all');
  const [movementTypeFilter, setMovementTypeFilter] = useState<string>('all');
  const [auditStatusFilter, setAuditStatusFilter] = useState<'all' | 'in_progress' | 'completed' | 'cancelled'>('all');

  // Filter Drawer disclosure open flags (#1 Date & #last Sort open by default)
  const [openFilterSections, setOpenFilterSections] = useState<Record<string, boolean>>({
    date: true,
    channel: false,
    health: false,
    category: false,
    supplier: false,
    poStatus: true,
    moveType: true,
    auditStatus: true,
    sort: true,
  });

  const [currentPage, setCurrentPage] = useState(1);
  const canvasRef = useRef<HTMLDivElement | null>(null);

  const notify = useCallback((message: string, tone: 'info' | 'success' | 'error' = 'success') => {
    setNotice({ id: `${Date.now()}-${Math.random()}`, message, tone });
  }, []);

  const broadcastInventoryMutation = useCallback(() => {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent('salon-inventory-updated'));
    window.dispatchEvent(new CustomEvent('salon-data-updated'));
  }, []);

  // ── Filter Controller & Atlas Return Pulse ─────────────────────────────────
  const isRightInspectorOpen = drawer !== null;
  const filterCtrl = useSalonFilterController(
    'salon_inventory_filter_rail_open',
    false,
    isRightInspectorOpen
  );

  const [highlightedProductId, triggerProductPulse] = useSalonAtlasReturnPulse();

  // ── Data Fetching ──────────────────────────────────────────────────────────
  const fetchCoreInventory = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setIsRefreshing(true);
    try {
      const [prodRes, statsRes, settingsRes, supRes, poRes] = await Promise.allSettled([
        apiClient<{ success: boolean; products: SalonProduct[] }>('/api/salon/products'),
        apiClient<{ success: boolean; stats: SalonInventoryStats }>('/api/salon/inventory/stats'),
        apiClient<{ success: boolean; settings: SalonInventorySettings }>('/api/salon/inventory/settings'),
        apiClient<{ success: boolean; suppliers: SalonSupplier[] }>('/api/salon/inventory/suppliers'),
        apiClient<{ success: boolean; purchaseOrders: SalonPurchaseOrder[] }>('/api/salon/inventory/purchase-orders'),
      ]);

      if (prodRes.status === 'fulfilled' && prodRes.value?.success && Array.isArray(prodRes.value.products)) {
        setProducts(prodRes.value.products);
      } else if (prodRes.status === 'rejected') {
        notify(prodRes.reason instanceof Error ? prodRes.reason.message : 'Unable to load salon inventory', 'error');
      }
      if (statsRes.status === 'fulfilled' && statsRes.value?.success && statsRes.value.stats) {
        setStats(statsRes.value.stats);
      }
      if (settingsRes.status === 'fulfilled' && settingsRes.value?.success && settingsRes.value.settings) {
        setSettings(settingsRes.value.settings);
      }
      if (supRes.status === 'fulfilled' && supRes.value?.success && Array.isArray(supRes.value.suppliers)) {
        setSuppliers(supRes.value.suppliers);
      }
      if (poRes.status === 'fulfilled' && poRes.value?.success && Array.isArray(poRes.value.purchaseOrders)) {
        setPurchaseOrders(poRes.value.purchaseOrders);
      }
      setReferenceNowMs(Date.now());
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, [notify]);

  const fetchSecondaryTabs = useCallback(async () => {
    const [movRes, recRes, audRes, staffRes] = await Promise.allSettled([
      apiClient<{ success: boolean; movements: SalonStockMovementRecord[] }>(
        '/api/salon/inventory/movements?limit=250'
      ),
      apiClient<{
        success: boolean;
        recipes?: SalonServiceRecipeSummary[];
        services?: SalonServiceRecipeSummary[];
      }>('/api/salon/inventory/recipes'),
      apiClient<{ success: boolean; audits: SalonStockAudit[] }>('/api/salon/inventory/audits'),
      apiClient<{ success: boolean; staff: StaffOption[] }>('/api/salon/staff'),
    ]);

    if (
      movRes.status === 'fulfilled' &&
      movRes.value?.success &&
      Array.isArray(movRes.value.movements)
    ) {
      setMovements(movRes.value.movements);
    }
    if (recRes.status === 'fulfilled' && recRes.value?.success) {
      const loadedRecipes = recRes.value.recipes || recRes.value.services;
      if (Array.isArray(loadedRecipes)) setRecipes(loadedRecipes);
    }
    if (
      audRes.status === 'fulfilled' &&
      audRes.value?.success &&
      Array.isArray(audRes.value.audits)
    ) {
      setAudits(audRes.value.audits);
    }
    if (
      staffRes.status === 'fulfilled' &&
      staffRes.value?.success &&
      Array.isArray(staffRes.value.staff)
    ) {
      setStaffList(staffRes.value.staff);
    }
  }, []);

  const refreshAll = useCallback(async (silent = true) => {
    await Promise.all([fetchCoreInventory(silent), fetchSecondaryTabs()]);
  }, [fetchCoreInventory, fetchSecondaryTabs]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchCoreInventory(false);
      void fetchSecondaryTabs();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [tenant?.id, fetchCoreInventory, fetchSecondaryTabs]);

  // Listen for branch changes & cross-module updates
  useEffect(() => {
    const handleSync = () => {
      void refreshAll(true);
    };
    window.addEventListener('tharo:branch_changed', handleSync);
    window.addEventListener('salon-inventory-updated', handleSync);
    window.addEventListener('salon-data-updated', handleSync);
    return () => {
      window.removeEventListener('tharo:branch_changed', handleSync);
      window.removeEventListener('salon-inventory-updated', handleSync);
      window.removeEventListener('salon-data-updated', handleSync);
    };
  }, [refreshAll]);

  // Load uncapped product ledger when inspecting a product
  const inspectedProductId = drawer?.kind === 'product_inspect' ? drawer.productId : null;
  useEffect(() => {
    if (!inspectedProductId) return;
    let active = true;
    const timer = window.setTimeout(() => {
      if (!active) return;
      setInspectedMovementsLoading(true);
      apiClient<{ success: boolean; history: SalonStockMovementRecord[] }>(
        `/api/salon/products/${inspectedProductId}/history`
      )
        .then((res) => {
          if (active && res?.success && Array.isArray(res.history)) {
            setInspectedMovements(res.history);
          }
        })
        .catch(() => {
          if (active) setInspectedMovements([]);
        })
        .finally(() => {
          if (active) setInspectedMovementsLoading(false);
        });
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [inspectedProductId, products]);

  // ── Derived Categories & Watchlist ─────────────────────────────────────────
  const categories = useMemo(() => {
    const configured =
      settings?.customCategories && settings.customCategories.length > 0
        ? settings.customCategories
        : DEFAULT_INVENTORY_CATEGORIES;
    const fromProducts = products.map((p) => p.subCategory).filter((v): v is string => Boolean(v));
    return Array.from(new Set([...configured, ...fromProducts]));
  }, [settings?.customCategories, products]);

  const watchlistItems = useMemo(() => {
    const soonLimit = referenceNowMs + 30 * 24 * 60 * 60 * 1000;
    return products
      .filter((p) => {
        const isLowOrOut = p.stockLevel <= p.lowStockThreshold;
        const expMs = p.expiryDate ? new Date(p.expiryDate).getTime() : NaN;
        const isExpiryRisk = !Number.isNaN(expMs) && expMs <= soonLimit;
        return isLowOrOut || isExpiryRisk;
      })
      .sort((a, b) => a.stockLevel - b.stockLevel);
  }, [products, referenceNowMs]);

  const dateRange = useMemo(
    () => computeDateRange(datePreset, customStartDate, customEndDate),
    [datePreset, customStartDate, customEndDate]
  );

  const matchesDateRange = useCallback(
    (iso?: string | null) => {
      if (!dateRange.startMs && !dateRange.endMs) return true;
      if (!iso) return false;
      const ms = new Date(iso).getTime();
      if (Number.isNaN(ms)) return false;
      if (dateRange.startMs && ms < dateRange.startMs) return false;
      if (dateRange.endMs && ms > dateRange.endMs) return false;
      return true;
    },
    [dateRange]
  );

  // ── Filtered Lists for All 4 Sub-Pages ─────────────────────────────────────
  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = referenceNowMs;
    const soonLimit = now + 30 * 24 * 60 * 60 * 1000;

    return products
      .filter((p) => {
        if (channelFilter !== 'all' && p.category !== channelFilter) return false;
        if (categoryFilter !== 'all' && (p.subCategory || 'General') !== categoryFilter) return false;
        if (supplierFilter !== 'all') {
          if (p.supplierId !== supplierFilter && p.supplierName !== supplierFilter) return false;
        }
        if (stockFilter === 'out' && p.stockLevel > 0) return false;
        if (stockFilter === 'low' && !(p.stockLevel > 0 && p.stockLevel <= p.lowStockThreshold)) return false;
        if (stockFilter === 'healthy' && p.stockLevel <= p.lowStockThreshold) return false;
        if (stockFilter === 'expired') {
          const ms = p.expiryDate ? new Date(p.expiryDate).getTime() : NaN;
          if (Number.isNaN(ms) || ms >= now) return false;
        }
        if (stockFilter === 'expiring_soon') {
          const ms = p.expiryDate ? new Date(p.expiryDate).getTime() : NaN;
          if (Number.isNaN(ms) || ms < now || ms > soonLimit) return false;
        }
        if (!matchesDateRange(p.updatedAt || p.createdAt)) return false;
        if (q) {
          const hay = [p.name, p.brand, p.sku, p.barcode, p.subCategory, p.supplierName]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortMode === 'stock_asc') return a.stockLevel - b.stockLevel || a.name.localeCompare(b.name);
        if (sortMode === 'value_desc') return b.stockLevel * b.costPrice - a.stockLevel * a.costPrice;
        if (sortMode === 'expiry_asc') {
          const aMs = a.expiryDate ? new Date(a.expiryDate).getTime() : Number.MAX_SAFE_INTEGER;
          const bMs = b.expiryDate ? new Date(b.expiryDate).getTime() : Number.MAX_SAFE_INTEGER;
          return aMs - bMs;
        }
        return a.name.localeCompare(b.name);
      });
  }, [
    products,
    channelFilter,
    categoryFilter,
    supplierFilter,
    stockFilter,
    matchesDateRange,
    searchQuery,
    sortMode,
    referenceNowMs,
  ]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return purchaseOrders.filter((po) => {
      if (poStatusFilter !== 'all' && po.status !== poStatusFilter) return false;
      if (!matchesDateRange(po.createdAt)) return false;
      if (q) {
        const hay = `${po.poNumber} ${po.supplierName} ${po.items.map((i) => i.productName).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [purchaseOrders, poStatusFilter, matchesDateRange, searchQuery]);

  const filteredSuppliers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return suppliers.filter((s) => {
      if (!q) return true;
      const hay = `${s.name} ${s.contactPerson || ''} ${s.phone || ''} ${s.gstin || ''} ${s.email || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [suppliers, searchQuery]);

  const filteredMovements = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return movements.filter((m) => {
      if (movementTypeFilter !== 'all' && m.type !== movementTypeFilter) return false;
      if (!matchesDateRange(m.createdAt)) return false;
      if (q) {
        const hay = `${m.productName || ''} ${m.sku || ''} ${m.reason || ''} ${m.performedBy || ''} ${m.staffName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [movements, movementTypeFilter, matchesDateRange, searchQuery]);

  const filteredRecipes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return recipes.filter((r) => {
      if (!q) return true;
      const hay = `${r.name} ${r.category || ''} ${(r.consumables || []).map((c) => c.productName).join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
  }, [recipes, searchQuery]);

  const filteredAudits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return audits.filter((a) => {
      if (auditStatusFilter !== 'all' && a.status !== auditStatusFilter) return false;
      if (!matchesDateRange(a.createdAt)) return false;
      if (q) {
        const hay = `${a.auditCode} ${a.scope} ${a.notes || ''} ${a.performedBy || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [audits, auditStatusFilter, matchesDateRange, searchQuery]);

  // Active list count for pagination
  const activeListCount = useMemo(() => {
    if (activeSubPage === 'catalog') return filteredProducts.length;
    if (activeSubPage === 'orders') {
      return ordersSection === 'purchase_orders' ? filteredOrders.length : filteredSuppliers.length;
    }
    if (activeSubPage === 'usage') {
      return usageSection === 'ledger' ? filteredMovements.length : filteredRecipes.length;
    }
    return activeAuditId ? 0 : filteredAudits.length;
  }, [
    activeSubPage,
    ordersSection,
    usageSection,
    activeAuditId,
    filteredProducts.length,
    filteredOrders.length,
    filteredSuppliers.length,
    filteredMovements.length,
    filteredRecipes.length,
    filteredAudits.length,
  ]);

  // ── Dynamic Page Size & Anchor Pagination ──────────────────────────────────
  const isCatalogGrid = activeSubPage === 'catalog' && viewMode === 'grid';
  const dynamicPageSize = useSalonDynamicPageSize({
    containerRef: canvasRef,
    viewMode: isCatalogGrid ? 'grid' : 'table',
    isFilterRailDocked: filterCtrl.isInlineDocked,
    isRightInspectorOpen,
    hasKpiRow: showKpiWidgets,
    tableRowHeight: activeSubPage === 'catalog' ? 56 : 54,
    gridCardHeight: 168,
    mobileCardHeight: 108,
    maxGridCols: 4,
    gridBreakpoints: CATALOG_GRID_BREAKPOINTS,
    minRows: 3,
    layoutKey: `${activeSubPage}-${ordersSection}-${usageSection}-${viewMode}-${filterCtrl.isDockedOpen}-${isRightInspectorOpen}-${showKpiWidgets}`,
  });

  const activeItemsForAnchor = useMemo<Array<{ _id: string }>>(() => {
    if (activeSubPage === 'catalog') return filteredProducts;
    if (activeSubPage === 'orders') return ordersSection === 'purchase_orders' ? filteredOrders : filteredSuppliers;
    if (activeSubPage === 'usage') return usageSection === 'ledger' ? filteredMovements : filteredRecipes;
    return filteredAudits;
  }, [
    activeSubPage,
    ordersSection,
    usageSection,
    filteredProducts,
    filteredOrders,
    filteredSuppliers,
    filteredMovements,
    filteredRecipes,
    filteredAudits,
  ]);

  const activeAnchorId =
    drawer?.kind === 'product_inspect'
      ? drawer.productId
      : drawer?.kind === 'po_inspect'
      ? drawer.orderId
      : null;

  useSalonAnchorPage({
    items: activeItemsForAnchor,
    getItemId: (item) => item._id,
    activeId: activeAnchorId,
    pageSize: dynamicPageSize,
    currentPage,
    onPageChange: setCurrentPage,
  });

  // Reset page to 1 whenever filters, search, sort, or sub-page changes
  const filterResetKey = `${activeSubPage}|${ordersSection}|${usageSection}|${searchQuery}|${datePreset}|${customStartDate}|${customEndDate}|${channelFilter}|${stockFilter}|${categoryFilter}|${supplierFilter}|${sortMode}|${poStatusFilter}|${movementTypeFilter}|${auditStatusFilter}`;
  const [prevFilterResetKey, setPrevFilterResetKey] = useState(filterResetKey);
  if (prevFilterResetKey !== filterResetKey) {
    setPrevFilterResetKey(filterResetKey);
    if (currentPage !== 1) setCurrentPage(1);
  }

  // Grid pinch-to-Atlas gesture on Catalog
  useSalonGridZoomGesture({
    containerRef: canvasRef,
    isGrid: activeSubPage === 'catalog' && viewMode === 'grid',
    isAtlas: activeSubPage === 'catalog' && viewMode === 'atlas',
    onZoomOut: () => setViewMode('atlas'),
    onZoomIn: () => setViewMode('grid'),
  });

  const paginatedProducts = useMemo(
    () => paginateSalonItems(filteredProducts, currentPage, dynamicPageSize).pagedItems,
    [filteredProducts, currentPage, dynamicPageSize]
  );
  const paginatedOrders = useMemo(
    () => paginateSalonItems(filteredOrders, currentPage, dynamicPageSize).pagedItems,
    [filteredOrders, currentPage, dynamicPageSize]
  );
  const paginatedSuppliers = useMemo(
    () => paginateSalonItems(filteredSuppliers, currentPage, dynamicPageSize).pagedItems,
    [filteredSuppliers, currentPage, dynamicPageSize]
  );
  const paginatedMovements = useMemo(
    () => paginateSalonItems(filteredMovements, currentPage, dynamicPageSize).pagedItems,
    [filteredMovements, currentPage, dynamicPageSize]
  );
  const paginatedRecipes = useMemo(
    () => paginateSalonItems(filteredRecipes, currentPage, dynamicPageSize).pagedItems,
    [filteredRecipes, currentPage, dynamicPageSize]
  );
  const paginatedAudits = useMemo(
    () => paginateSalonItems(filteredAudits, currentPage, dynamicPageSize).pagedItems,
    [filteredAudits, currentPage, dynamicPageSize]
  );

  // Active filter count badge
  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (datePreset !== 'all') count++;
    if (activeSubPage === 'catalog') {
      if (channelFilter !== 'all') count++;
      if (stockFilter !== 'all') count++;
      if (categoryFilter !== 'all') count++;
      if (supplierFilter !== 'all') count++;
    } else if (activeSubPage === 'orders' && poStatusFilter !== 'all') {
      count++;
    } else if (activeSubPage === 'usage' && movementTypeFilter !== 'all') {
      count++;
    } else if (activeSubPage === 'audit' && auditStatusFilter !== 'all') {
      count++;
    }
    return count;
  }, [
    datePreset,
    activeSubPage,
    channelFilter,
    stockFilter,
    categoryFilter,
    supplierFilter,
    poStatusFilter,
    movementTypeFilter,
    auditStatusFilter,
  ]);

  const handleResetFilters = useCallback(() => {
    setSearchQuery('');
    setDatePreset('all');
    setCustomStartDate('');
    setCustomEndDate('');
    setChannelFilter('all');
    setStockFilter('all');
    setCategoryFilter('all');
    setSupplierFilter('all');
    setSortMode('name');
    setPoStatusFilter('all');
    setMovementTypeFilter('all');
    setAuditStatusFilter('all');
  }, []);

  // ── Mutation Handlers ──────────────────────────────────────────────────────
  const handleSaveProduct = async (payload: ProductFormPayload) => {
    setIsSubmitting(true);
    try {
      if (drawer?.kind === 'product_edit') {
        const res = await apiClient<{ success: boolean; product: SalonProduct; error?: string }>(
          `/api/salon/products/${drawer.product._id}`,
          { method: 'PUT', body: JSON.stringify(payload) }
        );
        if (!res?.success) throw new Error(res?.error || 'Failed to update product');
        notify(`${res.product.name} updated`);
        setDrawer({ kind: 'product_inspect', productId: res.product._id });
      } else {
        const res = await apiClient<{ success: boolean; product: SalonProduct; error?: string }>(
          '/api/salon/products',
          { method: 'POST', body: JSON.stringify(payload) }
        );
        if (!res?.success) throw new Error(res?.error || 'Failed to create product');
        notify(`${res.product.name} added to inventory`);
        setDrawer({ kind: 'product_inspect', productId: res.product._id });
      }
      await refreshAll(true);
      broadcastInventoryMutation();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Unable to save product', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAdjustStock = async (product: SalonProduct, payload: StockAdjustPayload) => {
    setIsSubmitting(true);
    try {
      const res = await apiClient<{ success: boolean; product: SalonProduct; error?: string }>(
        `/api/salon/products/${product._id}/stock`,
        { method: 'PATCH', body: JSON.stringify(payload) }
      );
      if (!res?.success) throw new Error(res?.error || 'Stock adjustment failed');
      notify(`Stock updated to ${res.product.stockLevel} for ${res.product.name}`);
      setDrawer({ kind: 'product_inspect', productId: res.product._id });
      await refreshAll(true);
      broadcastInventoryMutation();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Unable to adjust stock', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const requestDeleteProduct = (product: SalonProduct, anchorEl?: HTMLElement | null) => {
    setConfirmState({
      title: `Remove ${product.name}?`,
      description: 'This SKU will be archived from active inventory while preserving historical invoices and ledger entries.',
      confirmLabel: 'Remove SKU',
      tone: 'danger',
      anchorEl,
      action: async () => {
        const res = await apiClient<{ success: boolean; error?: string }>(
          `/api/salon/products/${product._id}`,
          { method: 'DELETE' }
        );
        if (!res?.success) throw new Error(res?.error || 'Failed to remove product');
        setSelectedProductIds((prev) => prev.filter((id) => id !== product._id));
        if (drawer?.kind === 'product_inspect' && drawer.productId === product._id) {
          setDrawer(null);
        }
        notify(`${product.name} removed`);
        await refreshAll(true);
        broadcastInventoryMutation();
      },
    });
  };

  const handleBulkUpdate = async (payload: BulkUpdatePayload) => {
    if (selectedProductIds.length === 0) return;
    setIsSubmitting(true);
    try {
      const res = await apiClient<{ success: boolean; modifiedCount?: number; error?: string }>(
        '/api/salon/products/bulk-update',
        { method: 'POST', body: JSON.stringify({ productIds: selectedProductIds, ...payload }) }
      );
      if (!res?.success) throw new Error(res?.error || 'Bulk update failed');
      notify(`Updated ${res.modifiedCount ?? selectedProductIds.length} SKUs`);
      setSelectedProductIds([]);
      setDrawer(null);
      await refreshAll(true);
      broadcastInventoryMutation();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Bulk update failed', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const requestBulkDelete = (anchorEl?: HTMLElement | null) => {
    if (selectedProductIds.length === 0) return;
    const count = selectedProductIds.length;
    setConfirmState({
      title: `Remove ${count} selected ${count === 1 ? 'SKU' : 'SKUs'}?`,
      description: 'Selected products will be archived from active stock while keeping past ledger history intact.',
      confirmLabel: `Remove ${count}`,
      tone: 'danger',
      anchorEl,
      action: async () => {
        await Promise.all(
          selectedProductIds.map((id) => apiClient(`/api/salon/products/${id}`, { method: 'DELETE' }))
        );
        setSelectedProductIds([]);
        setDrawer(null);
        notify(`Removed ${count} SKUs`);
        await refreshAll(true);
        broadcastInventoryMutation();
      },
    });
  };

  const handleSaveCategories = async (
    nextCategories: string[],
    renamed?: { from: string; to: string }
  ) => {
    setIsSubmitting(true);
    try {
      const res = await apiClient<{ success: boolean; settings: SalonInventorySettings; error?: string }>(
        '/api/salon/inventory/settings',
        {
          method: 'PUT',
          body: JSON.stringify({
            customCategories: nextCategories,
            ...(renamed ? { renameCategories: { [renamed.from]: renamed.to } } : {}),
          }),
        }
      );
      if (!res?.success) throw new Error(res?.error || 'Failed to save categories');
      setSettings(res.settings);
      notify(renamed ? `Renamed "${renamed.from}" to "${renamed.to}"` : 'Categories updated');
      await refreshAll(true);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to update categories', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreatePo = async (payload: CreatePoPayload) => {
    setIsSubmitting(true);
    try {
      const res = await apiClient<{ success: boolean; purchaseOrder: SalonPurchaseOrder; error?: string }>(
        '/api/salon/inventory/purchase-orders',
        { method: 'POST', body: JSON.stringify(payload) }
      );
      if (!res?.success) throw new Error(res?.error || 'Failed to create purchase order');
      notify(`Created ${res.purchaseOrder.poNumber}`);
      setActiveSubPage('orders');
      setOrdersSection('purchase_orders');
      setDrawer({ kind: 'po_inspect', orderId: res.purchaseOrder._id });
      await refreshAll(true);
      broadcastInventoryMutation();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Unable to create purchase order', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdatePoStatus = async (orderId: string, status: 'ordered' | 'cancelled') => {
    setIsSubmitting(true);
    try {
      const res = await apiClient<{ success: boolean; purchaseOrder: SalonPurchaseOrder; error?: string }>(
        `/api/salon/inventory/purchase-orders/${orderId}`,
        { method: 'PUT', body: JSON.stringify({ status }) }
      );
      if (!res?.success) throw new Error(res?.error || 'Failed to update purchase order');
      notify(`${res.purchaseOrder.poNumber} marked as ${status}`);
      await refreshAll(true);
      broadcastInventoryMutation();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Unable to update purchase order', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReceiveGrn = async (orderId: string, payload: GrnReceivePayload) => {
    setIsSubmitting(true);
    try {
      const res = await apiClient<{ success: boolean; purchaseOrder: SalonPurchaseOrder; error?: string }>(
        `/api/salon/inventory/purchase-orders/${orderId}/receive`,
        { method: 'POST', body: JSON.stringify(payload) }
      );
      if (!res?.success) throw new Error(res?.error || 'Failed to post GRN');
      notify(`GRN posted for ${res.purchaseOrder.poNumber} — stock and WAC updated`);
      setDrawer({ kind: 'po_inspect', orderId: res.purchaseOrder._id, receiveMode: false });
      await refreshAll(true);
      broadcastInventoryMutation();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Unable to receive GRN', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveSupplier = async (payload: SupplierFormPayload) => {
    setIsSubmitting(true);
    try {
      const editing = drawer?.kind === 'supplier_form' ? drawer.supplier : null;
      const url = editing
        ? `/api/salon/inventory/suppliers/${editing._id}`
        : '/api/salon/inventory/suppliers';
      const res = await apiClient<{ success: boolean; supplier: SalonSupplier; error?: string }>(url, {
        method: editing ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      });
      if (!res?.success) throw new Error(res?.error || 'Failed to save supplier');
      notify(editing ? `${res.supplier.name} updated` : `${res.supplier.name} added`);
      setDrawer(null);
      await refreshAll(true);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Unable to save supplier', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const requestDeleteSupplier = (supplier: SalonSupplier, anchorEl?: HTMLElement | null) => {
    setConfirmState({
      title: `Remove ${supplier.name}?`,
      description: 'This vendor will be archived from active supplier selections while preserving past purchase orders.',
      confirmLabel: 'Remove Supplier',
      tone: 'danger',
      anchorEl,
      action: async () => {
        const res = await apiClient<{ success: boolean; error?: string }>(
          `/api/salon/inventory/suppliers/${supplier._id}`,
          { method: 'DELETE' }
        );
        if (!res?.success) throw new Error(res?.error || 'Failed to remove supplier');
        notify(`${supplier.name} removed`);
        await refreshAll(true);
      },
    });
  };

  const handleLogUsage = async (payload: UsageLogPayload) => {
    setIsSubmitting(true);
    try {
      const res = await apiClient<{ success: boolean; error?: string }>('/api/salon/inventory/usage', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (!res?.success) throw new Error(res?.error || 'Failed to log usage');
      notify(payload.type === 'wastage' ? 'Wastage recorded in ledger' : 'Backbar usage recorded');
      setDrawer(null);
      await refreshAll(true);
      broadcastInventoryMutation();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Unable to log usage', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveRecipe = async (serviceId: string, consumables: SalonServiceConsumable[]) => {
    setIsSubmitting(true);
    try {
      const res = await apiClient<{ success: boolean; error?: string }>(
        `/api/salon/inventory/recipes/${serviceId}`,
        { method: 'PUT', body: JSON.stringify({ consumables }) }
      );
      if (!res?.success) throw new Error(res?.error || 'Failed to save recipe');
      notify('Service backbar recipe saved');
      setDrawer(null);
      await fetchSecondaryTabs();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Unable to save recipe', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStartAudit = async (payload: {
    scope: AuditScopeValue;
    scopeCategory?: string;
    notes?: string;
  }) => {
    setIsSubmitting(true);
    try {
      const res = await apiClient<{ success: boolean; audit: SalonStockAudit; error?: string }>(
        '/api/salon/inventory/audits',
        { method: 'POST', body: JSON.stringify(payload) }
      );
      if (!res?.success) throw new Error(res?.error || 'Failed to start stock audit');
      notify(`Audit ${res.audit.auditCode} started`);
      setDrawer(null);
      setActiveSubPage('audit');
      setActiveAuditId(res.audit._id);
      await fetchSecondaryTabs();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Unable to start audit', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveAuditDraft = async (auditId: string, entries: SalonStockAuditEntry[]) => {
    setIsSubmitting(true);
    try {
      const res = await apiClient<{ success: boolean; audit: SalonStockAudit; error?: string }>(
        `/api/salon/inventory/audits/${auditId}`,
        { method: 'PATCH', body: JSON.stringify({ entries }) }
      );
      if (!res?.success) throw new Error(res?.error || 'Failed to save audit counts');
      notify('Audit draft saved');
      await fetchSecondaryTabs();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Unable to save audit draft', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const requestFinalizeAudit = (
    audit: SalonStockAudit,
    entries: SalonStockAuditEntry[],
    anchorEl: HTMLElement
  ) => {
    const changed = entries.filter((e) => e.varianceQty !== 0).length;
    setConfirmState({
      title: `Finalize ${audit.auditCode}?`,
      description:
        changed > 0
          ? `This will reconcile ${changed} SKU variances into live branch stock and write permanent audit ledger entries.`
          : 'All counted SKUs match system stock. Finalizing will stamp the last audited date.',
      confirmLabel: 'Reconcile & Finalize',
      tone: 'primary',
      anchorEl,
      action: async () => {
        const res = await apiClient<{ success: boolean; audit: SalonStockAudit; error?: string }>(
          `/api/salon/inventory/audits/${audit._id}/finalize`,
          { method: 'POST', body: JSON.stringify({ entries }) }
        );
        if (!res?.success) throw new Error(res?.error || 'Failed to finalize audit');
        notify(`${audit.auditCode} finalized and stock reconciled`);
        await refreshAll(true);
        broadcastInventoryMutation();
      },
    });
  };

  const requestCancelAudit = (audit: SalonStockAudit, anchorEl: HTMLElement) => {
    setConfirmState({
      title: `Cancel ${audit.auditCode}?`,
      description: 'Cancelling discards this stocktake session without modifying any live inventory counts.',
      confirmLabel: 'Cancel Audit',
      tone: 'danger',
      anchorEl,
      action: async () => {
        const res = await apiClient<{ success: boolean; error?: string }>(
          `/api/salon/inventory/audits/${audit._id}`,
          { method: 'PATCH', body: JSON.stringify({ status: 'cancelled' }) }
        );
        if (!res?.success) throw new Error(res?.error || 'Failed to cancel audit');
        notify(`${audit.auditCode} cancelled`);
        setActiveAuditId(null);
        await fetchSecondaryTabs();
      },
    });
  };

  // ── CSV Export for Active Sub-Page ─────────────────────────────────────────
  const handleExportCsv = useCallback(() => {
    const stamp = new Date().toISOString().slice(0, 10);
    if (activeSubPage === 'catalog') {
      exportRowsToCsv(
        `salon-inventory-catalog-${stamp}.csv`,
        ['Name', 'Brand', 'SKU', 'Barcode', 'Channel', 'Category', 'On Hand', 'Reorder Point', 'Par Level', 'WAC Cost', 'Retail MRP', 'Supplier', 'Expiry'],
        filteredProducts.map((p) => [
          p.name,
          p.brand || '',
          p.sku,
          p.barcode || '',
          p.category === 'Retail' ? 'Retail' : 'Backbar',
          p.subCategory || '',
          p.stockLevel,
          p.lowStockThreshold,
          p.parLevel ?? '',
          p.costPrice,
          p.price,
          p.supplierName || '',
          p.expiryDate ? p.expiryDate.slice(0, 10) : '',
        ])
      );
      notify(`Exported ${filteredProducts.length} catalog SKUs`);
    } else if (activeSubPage === 'orders') {
      if (ordersSection === 'purchase_orders') {
        exportRowsToCsv(
          `salon-purchase-orders-${stamp}.csv`,
          ['PO Number', 'Supplier', 'Status', 'Items', 'Total Amount', 'Payment Status', 'Expected Date'],
          filteredOrders.map((po) => [
            po.poNumber,
            po.supplierName,
            po.status,
            po.items.length,
            po.totalAmount,
            po.paymentStatus,
            po.expectedDeliveryDate ? po.expectedDeliveryDate.slice(0, 10) : '',
          ])
        );
        notify(`Exported ${filteredOrders.length} purchase orders`);
      } else {
        exportRowsToCsv(
          `salon-suppliers-${stamp}.csv`,
          ['Supplier', 'Contact', 'Phone', 'Email', 'GSTIN', 'Payment Terms', 'Lead Time (Days)'],
          filteredSuppliers.map((s) => [
            s.name,
            s.contactPerson || '',
            s.phone || '',
            s.email || '',
            s.gstin || '',
            s.paymentTerms || '',
            s.leadTimeDays ?? '',
          ])
        );
        notify(`Exported ${filteredSuppliers.length} suppliers`);
      }
    } else if (activeSubPage === 'usage') {
      exportRowsToCsv(
        `salon-stock-ledger-${stamp}.csv`,
        ['Date', 'Product', 'SKU', 'Type', 'Delta', 'Before', 'After', 'Reason', 'Staff'],
        filteredMovements.map((m) => [
          m.createdAt,
          m.productName || '',
          m.sku || '',
          m.type,
          m.delta,
          m.previousStock,
          m.newStock,
          m.reason || '',
          m.staffName || m.performedBy || '',
        ])
      );
      notify(`Exported ${filteredMovements.length} ledger rows`);
    } else {
      exportRowsToCsv(
        `salon-stock-audits-${stamp}.csv`,
        ['Audit Code', 'Scope', 'Status', 'SKUs Counted', 'Variance Units', 'Variance Value', 'Created'],
        filteredAudits.map((a) => [
          a.auditCode,
          a.scope,
          a.status,
          a.totalSkusCounted,
          a.totalVarianceUnits,
          a.totalVarianceValue,
          a.createdAt || '',
        ])
      );
      notify(`Exported ${filteredAudits.length} audit sessions`);
    }
  }, [
    activeSubPage,
    ordersSection,
    filteredProducts,
    filteredOrders,
    filteredSuppliers,
    filteredMovements,
    filteredAudits,
    notify,
  ]);

  // One-click Draft PO from Reorder Watchlist (groups by primary low-stock supplier)
  const handleCreateWatchlistPo = () => {
    const lowStockSkus = products.filter((p) => p.stockLevel <= p.lowStockThreshold);
    const seed = lowStockSkus.length > 0 ? lowStockSkus.slice(0, 12) : watchlistItems.slice(0, 12);
    const primarySupplierId = seed.find((p) => p.supplierId)?.supplierId;
    setWatchlistOpen(false);
    setDrawer({ kind: 'po_create', supplierId: primarySupplierId, products: seed });
  };

  // ── Toolbar Primary Action Config ──────────────────────────────────────────
  const primaryAction = useMemo(() => {
    if (activeSubPage === 'catalog') {
      return {
        label: 'Add Product',
        mobileLabel: 'Add',
        hidden: drawer?.kind === 'product_create',
        onClick: () => setDrawer({ kind: 'product_create' }),
      };
    }
    if (activeSubPage === 'orders') {
      if (ordersSection === 'suppliers') {
        return {
          label: 'Add Supplier',
          mobileLabel: 'Supplier',
          hidden: drawer?.kind === 'supplier_form' && !drawer.supplier,
          onClick: () => setDrawer({ kind: 'supplier_form', supplier: null }),
        };
      }
      return {
        label: 'New PO',
        mobileLabel: 'PO',
        hidden: drawer?.kind === 'po_create',
        onClick: () => setDrawer({ kind: 'po_create' }),
      };
    }
    if (activeSubPage === 'usage') {
      return {
        label: 'Log Usage',
        mobileLabel: 'Log',
        hidden: drawer?.kind === 'usage_log',
        onClick: () => setDrawer({ kind: 'usage_log' }),
      };
    }
    return {
      label: 'Start Audit',
      mobileLabel: 'Audit',
      hidden: drawer?.kind === 'audit_start',
      onClick: () => setDrawer({ kind: 'audit_start' }),
    };
  }, [activeSubPage, ordersSection, drawer]);

  const overflowActions: SalonToolbarOverflowActionItem[] = useMemo(
    () => [
      {
        id: 'watchlist',
        label: 'Reorder Watchlist',
        icon: <Bell className="w-3.5 h-3.5" />,
        badgeCount: watchlistItems.length > 0 ? watchlistItems.length : undefined,
        isActive: watchlistOpen,
        onClick: () => setWatchlistOpen((o) => !o),
      },
      {
        id: 'refresh',
        label: 'Refresh',
        icon: <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />,
        onClick: () => void refreshAll(true),
      },
      {
        id: 'categories',
        label: 'Manage Categories',
        icon: <Tag className="w-3.5 h-3.5" />,
        isActive: drawer?.kind === 'categories',
        onClick: () => setDrawer({ kind: 'categories' }),
      },
      {
        id: 'export',
        label: 'Export CSV',
        icon: <Download className="w-3.5 h-3.5" />,
        onClick: handleExportCsv,
      },
    ],
    [watchlistItems.length, watchlistOpen, isRefreshing, refreshAll, drawer?.kind, handleExportCsv]
  );

  const catalogViewToggle = useMemo(
    () =>
      activeSubPage === 'catalog'
        ? {
            value: viewMode,
            layoutId: 'salon-inventory-view-toggle',
            ariaLabel: 'Catalog view layout',
            onChange: (next: string) => setViewMode(next as SalonViewMode),
            options: appendAtlasViewOption([
              { value: 'table', label: 'Table', icon: <List className="w-3.5 h-3.5" />, title: 'Table view' },
              {
                value: 'grid',
                label: 'Grid',
                icon: <LayoutGrid className="w-3.5 h-3.5" />,
                title: 'Grid view (double-click for Atlas)',
              },
            ]),
          }
        : undefined,
    [activeSubPage, viewMode]
  );

  const searchPlaceholder =
    activeSubPage === 'catalog'
      ? 'Search SKU, barcode, brand, supplier'
      : activeSubPage === 'orders'
      ? ordersSection === 'purchase_orders'
        ? 'Search PO number, supplier, SKU'
        : 'Search supplier, GSTIN, phone'
      : activeSubPage === 'usage'
      ? usageSection === 'ledger'
        ? 'Search ledger product, stylist, reason'
        : 'Search service or consumable'
      : 'Search audit code or scope';

  const inspectedProduct =
    drawer?.kind === 'product_inspect'
      ? products.find((p) => p._id === drawer.productId) || null
      : null;

  const inspectedOrder =
    drawer?.kind === 'po_inspect'
      ? purchaseOrders.find((po) => po._id === drawer.orderId) || null
      : null;

  const activeAudit = activeAuditId ? audits.find((a) => a._id === activeAuditId) || null : null;

  const riskCount = stats.lowStockCount + stats.outOfStockCount;
  const expiryRiskCount = stats.expiringSoonCount + stats.expiredCount;
  const healthyCount = Math.max(0, stats.totalProducts - riskCount);
  const totalForTrack = Math.max(1, stats.totalProducts);

  // Helper for filter rail pill buttons (matches canonical Tahoe white specular active pill)
  const renderFilterOption = (
    label: string,
    active: boolean,
    onClick: () => void,
    count?: number
  ) => (
    <button
      key={label}
      type="button"
      onClick={onClick}
      className={`tahoe-touch-target relative w-full min-h-[38px] sm:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 text-xs transition-all cursor-pointer ${
        active
          ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
          : 'font-medium text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/[0.06]'
      }`}
    >
      <span className="text-left leading-snug truncate">{label}</span>
      {count !== undefined && (
        <span
          className={`text-[10.5px] font-semibold tabular-nums shrink-0 ${
            active
              ? 'text-[#0f766e]/80 dark:text-teal-300/80'
              : 'text-slate-400 dark:text-zinc-500'
          }`}
        >
          {count}
        </span>
      )}
    </button>
  );

  return (
    <div className="flex flex-col h-full min-h-0 gap-2.5">
      {/* ── 1. Collapsible Bento KPI Strip (4 Operational Cards) ─────────── */}
      <SalonKpiStrip visible={showKpiWidgets} columns={4}>
        <SalonKpiCard
          label="Reorder & Expiry Risk"
          value={<span className="tabular-nums">{riskCount}</span>}
          subtext={
            <span className="tabular-nums">
              {stats.outOfStockCount} out · {expiryRiskCount} exp risk
            </span>
          }
          tone={riskCount > 0 || expiryRiskCount > 0 ? 'amber' : 'teal'}
          isActive={activeSubPage === 'catalog' && (stockFilter === 'low' || stockFilter === 'out')}
          onClick={() => {
            setActiveSubPage('catalog');
            setStockFilter((prev) => (prev === 'low' ? 'all' : 'low'));
          }}
          bottomVisual={
            <MicroProportionalTrack
              segments={[
                { pct: (healthyCount / totalForTrack) * 100, tone: 'teal', label: 'Healthy' },
                { pct: (stats.lowStockCount / totalForTrack) * 100, tone: 'amber', label: 'Low Stock' },
                { pct: (stats.outOfStockCount / totalForTrack) * 100, tone: 'pink', label: 'Out of Stock' },
              ]}
            />
          }
        />

        <SalonKpiCard
          label="Retail Shelf & Margin"
          value={<span className="tabular-nums">{formatInr(stats.totalRetailValue)}</span>}
          subtext={
            <span className="tabular-nums">
              Margin {formatInr(stats.potentialMargin)} ({stats.retailMarginPct}%)
            </span>
          }
          tone="teal"
          isActive={activeSubPage === 'catalog' && channelFilter === 'Retail'}
          onClick={() => {
            setActiveSubPage('catalog');
            setChannelFilter((prev) => (prev === 'Retail' ? 'all' : 'Retail'));
          }}
          microVisual={<MicroGradientRing pct={stats.retailMarginPct} tone="teal" />}
        />

        <SalonKpiCard
          label="Backbar Capital"
          value={<span className="tabular-nums">{formatInr(stats.backbarCostValue)}</span>}
          subtext={
            <span className="tabular-nums">
              {stats.supplyCount} supplies · {formatInr(stats.shrinkage30dValue)} 30d loss
            </span>
          }
          tone="neutral"
          isActive={activeSubPage === 'catalog' && channelFilter === 'Professional_Supply'}
          onClick={() => {
            setActiveSubPage('catalog');
            setChannelFilter((prev) => (prev === 'Professional_Supply' ? 'all' : 'Professional_Supply'));
          }}
          microVisual={
            <MicroCapsuleBars
              values={[
                Math.max(1, stats.retailCount),
                Math.max(1, stats.supplyCount),
                Math.max(1, stats.pendingPoCount),
              ]}
              labels={['Retail SKUs', 'Backbar SKUs', 'Open POs']}
              tone="teal"
            />
          }
        />

        <SalonKpiCard
          label="Open Orders & Audits"
          value={<span className="tabular-nums">{stats.pendingPoCount} POs</span>}
          subtext={
            <span className="tabular-nums">
              {stats.onOrderUnitsTotal} units on order
              {stats.lastAuditDate ? ` · Audited ${formatShortDate(stats.lastAuditDate)}` : ''}
            </span>
          }
          tone="sky"
          isActive={activeSubPage === 'orders'}
          onClick={() => {
            setActiveSubPage('orders');
            setOrdersSection('purchase_orders');
          }}
        />
      </SalonKpiStrip>

      {/* ── 2. Workspace Row: Adaptive Filter Rail + Main Canvas + Split Inspector ── */}
      <MotionConfig reducedMotion="user">
        <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-hidden min-w-0">
          {/* Adaptive Left Filter Drawer */}
          <SalonAdaptiveFilterDrawer
            mode={filterCtrl.mode}
            isDockedOpen={filterCtrl.isDockedOpen}
            isOverlayOpen={filterCtrl.isOverlayOpen}
            onCloseOverlay={filterCtrl.closeOverlay}
            ariaLabel="Inventory Filters"
          >
            <div className="flex flex-col h-full min-h-0 overflow-hidden">
              {/* Pinned Filter Header */}
              <div className="p-3 pb-2.5 space-y-2.5 shrink-0">
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <h3 className="text-[13.5px] font-semibold tracking-tight text-slate-900 dark:text-white truncate">
                    Filters
                  </h3>
                  <div className="flex items-center gap-1 shrink-0">
                    {(activeFiltersCount > 0 || searchQuery.trim() !== '') && (
                      <button
                        type="button"
                        onClick={handleResetFilters}
                        className="tahoe-touch-target relative text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                    {filterCtrl.mode !== 'overlay' && (
                      <button
                        type="button"
                        onClick={() => {
                          if (filterCtrl.mode === 'docked') {
                            filterCtrl.toggleFilters();
                          } else {
                            filterCtrl.closeOverlay();
                          }
                        }}
                        title="Close Filters Sidebar"
                        aria-label="Close Filters Sidebar"
                        className="tahoe-touch-target relative w-7 h-7 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/[0.08] transition cursor-pointer"
                      >
                        {filterCtrl.mode === 'docked' ? (
                          <PanelLeftClose className="w-3.5 h-3.5" />
                        ) : (
                          <X className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Scrollable Disclosure Sections */}
              <div className="px-3 pt-1 pb-3 space-y-2.5 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
                {/* #1 Date & Financial Year (Required first & open by default) */}
            <SalonFilterDisclosureSection
              title="Date & Financial Year"
              isOpen={openFilterSections.date}
              onToggle={() => setOpenFilterSections((s) => ({ ...s, date: !s.date }))}
              summary={getDatePeriodLabel(datePreset)}
            >
              {(
                [
                  ['all', 'All Time'],
                  ['this_month', 'This Month'],
                  ['last_30d', 'Last 30 Days'],
                  ['fy_2025_26', 'FY 2025–26'],
                  ['fy_2026_27', 'FY 2026–27'],
                  ['custom', 'Custom Range'],
                ] as Array<[DatePeriodPreset, string]>
              ).map(([val, lbl]) => renderFilterOption(lbl, datePreset === val, () => setDatePreset(val)))}
              {datePreset === 'custom' && (
                <div className="px-1.5 pt-1.5 space-y-1.5">
                  <SalonDatePicker
                    value={customStartDate}
                    onValueChange={setCustomStartDate}
                    placeholder="From date"
                    className="w-full h-8 px-2.5 rounded-lg text-xs bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10"
                  />
                  <SalonDatePicker
                    value={customEndDate}
                    onValueChange={setCustomEndDate}
                    placeholder="To date"
                    className="w-full h-8 px-2.5 rounded-lg text-xs bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10"
                  />
                </div>
              )}
            </SalonFilterDisclosureSection>

            {/* Sub-page specific filters */}
            {activeSubPage === 'catalog' && (
              <>
                <SalonFilterDisclosureSection
                  title="Channel"
                  isOpen={openFilterSections.channel}
                  onToggle={() => setOpenFilterSections((s) => ({ ...s, channel: !s.channel }))}
                  summary={
                    channelFilter === 'all'
                      ? 'All'
                      : channelFilter === 'Retail'
                      ? 'Retail'
                      : 'Backbar'
                  }
                >
                  {renderFilterOption('All Channels', channelFilter === 'all', () => setChannelFilter('all'), stats.totalProducts)}
                  {renderFilterOption('Retail', channelFilter === 'Retail', () => setChannelFilter('Retail'), stats.retailCount)}
                  {renderFilterOption('Backbar', channelFilter === 'Professional_Supply', () => setChannelFilter('Professional_Supply'), stats.supplyCount)}
                </SalonFilterDisclosureSection>

                <SalonFilterDisclosureSection
                  title="Stock Health"
                  isOpen={openFilterSections.health}
                  onToggle={() => setOpenFilterSections((s) => ({ ...s, health: !s.health }))}
                  summary={stockFilter === 'all' ? 'All' : stockFilter.replace('_', ' ')}
                >
                  {renderFilterOption('All Statuses', stockFilter === 'all', () => setStockFilter('all'))}
                  {renderFilterOption('In Stock', stockFilter === 'healthy', () => setStockFilter('healthy'))}
                  {renderFilterOption('Low Stock', stockFilter === 'low', () => setStockFilter('low'), stats.lowStockCount)}
                  {renderFilterOption('Out of Stock', stockFilter === 'out', () => setStockFilter('out'), stats.outOfStockCount)}
                  {renderFilterOption('Expiring <= 30d', stockFilter === 'expiring_soon', () => setStockFilter('expiring_soon'), stats.expiringSoonCount)}
                  {renderFilterOption('Expired', stockFilter === 'expired', () => setStockFilter('expired'), stats.expiredCount)}
                </SalonFilterDisclosureSection>

                <SalonFilterDisclosureSection
                  title="Category"
                  isOpen={openFilterSections.category}
                  onToggle={() => setOpenFilterSections((s) => ({ ...s, category: !s.category }))}
                  summary={categoryFilter === 'all' ? 'All' : categoryFilter}
                  headerAction={
                    <button
                      type="button"
                      onClick={() => setDrawer({ kind: 'categories' })}
                      className="text-[11px] font-medium text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                    >
                      Manage
                    </button>
                  }
                >
                  {renderFilterOption('All Categories', categoryFilter === 'all', () => setCategoryFilter('all'))}
                  {categories.map((cat) =>
                    renderFilterOption(
                      cat,
                      categoryFilter === cat,
                      () => setCategoryFilter(cat),
                      products.filter((p) => (p.subCategory || 'General') === cat).length
                    )
                  )}
                </SalonFilterDisclosureSection>

                {suppliers.length > 0 && (
                  <SalonFilterDisclosureSection
                    title="Supplier"
                    isOpen={openFilterSections.supplier}
                    onToggle={() => setOpenFilterSections((s) => ({ ...s, supplier: !s.supplier }))}
                    summary={
                      supplierFilter === 'all'
                        ? 'All'
                        : suppliers.find((s) => s._id === supplierFilter)?.name || 'Filtered'
                    }
                  >
                    {renderFilterOption('All Suppliers', supplierFilter === 'all', () => setSupplierFilter('all'))}
                    {suppliers.map((sup) =>
                      renderFilterOption(sup.name, supplierFilter === sup._id, () => setSupplierFilter(sup._id))
                    )}
                  </SalonFilterDisclosureSection>
                )}

                <SalonAtlasFilterSection
                  layoutId="salon-inventory-atlas"
                  domainLabel="Category"
                  isVisible={viewMode === 'atlas'}
                />

                <SalonFilterDisclosureSection
                  title="Sort"
                  isOpen={openFilterSections.sort}
                  onToggle={() => setOpenFilterSections((s) => ({ ...s, sort: !s.sort }))}
                  summary={sortMode.replace('_', ' ')}
                >
                  {renderFilterOption('Name (A–Z)', sortMode === 'name', () => setSortMode('name'))}
                  {renderFilterOption('Lowest Stock First', sortMode === 'stock_asc', () => setSortMode('stock_asc'))}
                  {renderFilterOption('Highest Cost Value', sortMode === 'value_desc', () => setSortMode('value_desc'))}
                  {renderFilterOption('Expiry Soonest', sortMode === 'expiry_asc', () => setSortMode('expiry_asc'))}
                </SalonFilterDisclosureSection>
              </>
            )}

            {activeSubPage === 'orders' && (
              <SalonFilterDisclosureSection
                title="Order Status"
                isOpen={openFilterSections.poStatus}
                onToggle={() => setOpenFilterSections((s) => ({ ...s, poStatus: !s.poStatus }))}
                summary={poStatusFilter === 'all' ? 'All' : poStatusFilter}
              >
                {(
                  [
                    ['all', 'All Orders'],
                    ['draft', 'Draft'],
                    ['ordered', 'Ordered'],
                    ['partially_received', 'Partial GRN'],
                    ['received', 'Received'],
                    ['cancelled', 'Cancelled'],
                  ] as Array<['all' | SalonPurchaseOrderStatus, string]>
                ).map(([val, lbl]) => renderFilterOption(lbl, poStatusFilter === val, () => setPoStatusFilter(val)))}
              </SalonFilterDisclosureSection>
            )}

            {activeSubPage === 'usage' && (
              <SalonFilterDisclosureSection
                title="Movement Type"
                isOpen={openFilterSections.moveType}
                onToggle={() => setOpenFilterSections((s) => ({ ...s, moveType: !s.moveType }))}
                summary={movementTypeFilter === 'all' ? 'All' : movementTypeFilter.replace('_', ' ')}
              >
                {[
                  ['all', 'All Movements'],
                  ['grn_receipt', 'GRN Receipt'],
                  ['pos_sale', 'POS Sale'],
                  ['pos_return', 'POS Refund'],
                  ['service_consumption', 'Service Recipe'],
                  ['backbar_usage', 'Backbar Usage'],
                  ['wastage', 'Wastage'],
                  ['audit_adjustment', 'Stock Audit'],
                  ['manual_add', 'Manual Add'],
                  ['manual_deduct', 'Manual Deduct'],
                ].map(([val, lbl]) =>
                  renderFilterOption(lbl, movementTypeFilter === val, () => setMovementTypeFilter(val))
                )}
              </SalonFilterDisclosureSection>
            )}

            {activeSubPage === 'audit' && (
              <SalonFilterDisclosureSection
                title="Audit Status"
                isOpen={openFilterSections.auditStatus}
                onToggle={() => setOpenFilterSections((s) => ({ ...s, auditStatus: !s.auditStatus }))}
                summary={auditStatusFilter === 'all' ? 'All' : auditStatusFilter}
              >
                {(
                  [
                    ['all', 'All Audits'],
                    ['in_progress', 'In Progress'],
                    ['completed', 'Completed'],
                    ['cancelled', 'Cancelled'],
                  ] as Array<['all' | 'in_progress' | 'completed' | 'cancelled', string]>
                ).map(([val, lbl]) =>
                  renderFilterOption(lbl, auditStatusFilter === val, () => setAuditStatusFilter(val))
                )}
              </SalonFilterDisclosureSection>
            )}
              </div>
            </div>
          </SalonAdaptiveFilterDrawer>

          {/* Main Operations Column */}
          <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden lg:gap-3 @container">
            {/* Unified Single-Row Toolbar */}
            <SalonToolbarBar compactThreshold={980} className="shrink-0">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                {!filterCtrl.isInlineDocked && (
                  <SalonFiltersToggleButton
                    isOpen={filterCtrl.isFilterVisible}
                    activeCount={activeFiltersCount}
                    onClick={filterCtrl.toggleFilters}
                    compact={filterCtrl.isToolbarCompact}
                  />
                )}

                <SalonSegmentedControl<InventorySubPage>
                  value={activeSubPage}
                  onChange={(next) => {
                    setActiveSubPage(next);
                    setActiveAuditId(null);
                    setSelectedProductIds([]);
                  }}
                  layoutId="salon-inventory-subpages"
                  ariaLabel="Inventory sub-pages"
                  className="shrink-0"
                  options={[
                    {
                      value: 'catalog',
                      ariaLabel: 'Catalog',
                      label: (
                        <span className="inline-flex items-center gap-1.5">
                          <Package className="w-3.5 h-3.5 shrink-0" />
                          <span>Catalog</span>
                        </span>
                      ),
                    },
                    {
                      value: 'orders',
                      ariaLabel: 'Orders',
                      label: (
                        <span className="inline-flex items-center gap-1.5">
                          <Truck className="w-3.5 h-3.5 shrink-0" />
                          <span>Orders</span>
                        </span>
                      ),
                    },
                    {
                      value: 'usage',
                      ariaLabel: 'Usage',
                      label: (
                        <span className="inline-flex items-center gap-1.5">
                          <FlaskConical className="w-3.5 h-3.5 shrink-0" />
                          <span>Usage</span>
                        </span>
                      ),
                    },
                    {
                      value: 'audit',
                      ariaLabel: 'Audit',
                      label: (
                        <span className="inline-flex items-center gap-1.5">
                          <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
                          <span>Audit</span>
                        </span>
                      ),
                    },
                  ]}
                />

                {filterCtrl.showToolbarSearch && (
                  <SalonToolbarSearch
                    value={searchQuery}
                    onChange={setSearchQuery}
                    placeholder={searchPlaceholder}
                    compact={filterCtrl.isSearchCompact}
                    className="flex-1 min-w-0 max-w-[320px]"
                  />
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {activeListCount > 0 && (
                  <SalonListPagination
                    totalItems={activeListCount}
                    currentPage={currentPage}
                    pageSize={dynamicPageSize}
                    onPageChange={setCurrentPage}
                    isAtlasMode={activeSubPage === 'catalog' && viewMode === 'atlas'}
                    atlasClusterCount={categories.length}
                    onOpenAtlas={activeSubPage === 'catalog' ? () => setViewMode('atlas') : undefined}
                  />
                )}

                <span ref={setWatchlistAnchorEl} className="inline-flex items-center">
                  <SalonToolbarOverflowMenu
                    items={overflowActions}
                    viewToggle={catalogViewToggle}
                    hoverHighlightTone="default"
                  />
                </span>

                {!primaryAction.hidden && (
                  <SalonToolbarPrimaryButton
                    icon={<Plus className="w-3.5 h-3.5" />}
                    label={primaryAction.label}
                    mobileLabel={primaryAction.mobileLabel}
                    compact={filterCtrl.isToolbarCompact}
                    onClick={primaryAction.onClick}
                  />
                )}
              </div>
            </SalonToolbarBar>

          {/* Active Sub-Page Content */}
          {activeSubPage === 'catalog' && (
            <InventoryCatalogView
              loading={loading}
              viewMode={viewMode}
              products={products}
              filteredProducts={filteredProducts}
              paginatedProducts={paginatedProducts}
              dynamicPageSize={dynamicPageSize}
              selectedProductIds={selectedProductIds}
              activeProductId={inspectedProductId}
              highlightedProductId={highlightedProductId}
              onOrderUnitsMap={stats.onOrderUnitsMap || {}}
              canvasRef={canvasRef}
              onToggleSelect={(id) =>
                setSelectedProductIds((prev) =>
                  prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
                )
              }
              onToggleSelectAll={() => {
                const pageIds = paginatedProducts.map((p) => p._id);
                const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedProductIds.includes(id));
                setSelectedProductIds((prev) =>
                  allSelected
                    ? prev.filter((id) => !pageIds.includes(id))
                    : Array.from(new Set([...prev, ...pageIds]))
                );
              }}
              onInspectProduct={(p) => setDrawer({ kind: 'product_inspect', productId: p._id })}
              onEditProduct={(p) => setDrawer({ kind: 'product_edit', product: p })}
              onAdjustStock={(p) => setDrawer({ kind: 'stock_adjust', product: p })}
              onDeleteProduct={(p, el) => requestDeleteProduct(p, el)}
              onCreateProduct={() => setDrawer({ kind: 'product_create' })}
              onResetFilters={handleResetFilters}
              onNavigateToPOS={
                onNavigateToPOS
                  ? (pid) => {
                      const prod = products.find((item) => item._id === pid);
                      onNavigateToPOS(prod);
                    }
                  : undefined
              }
              onAtlasSelect={(p, targetPage) => {
                setViewMode('grid');
                setCurrentPage(targetPage);
                triggerProductPulse(p._id);
                setDrawer({ kind: 'product_inspect', productId: p._id });
              }}
              onAtlasFocusGroup={(groupKey) => setCategoryFilter(groupKey)}
              onExitAtlas={() => setViewMode('grid')}
            />
          )}

          {activeSubPage === 'orders' && (
            <InventoryOrdersView
              ordersSection={ordersSection}
              onChangeOrdersSection={(next) => {
                setOrdersSection(next);
                setCurrentPage(1);
              }}
              purchaseOrders={filteredOrders}
              paginatedOrders={paginatedOrders}
              suppliers={filteredSuppliers}
              paginatedSuppliers={paginatedSuppliers}
              activeOrderId={drawer?.kind === 'po_inspect' ? drawer.orderId : null}
              canvasRef={canvasRef}
              onInspectOrder={(po) => setDrawer({ kind: 'po_inspect', orderId: po._id, receiveMode: false })}
              onReceiveOrder={(po) => setDrawer({ kind: 'po_inspect', orderId: po._id, receiveMode: true })}
              onCreateOrder={(sup) => setDrawer({ kind: 'po_create', supplierId: sup?._id })}
              onCreateSupplier={() => setDrawer({ kind: 'supplier_form', supplier: null })}
              onEditSupplier={(sup) => setDrawer({ kind: 'supplier_form', supplier: sup })}
              onDeleteSupplier={(sup, el) => requestDeleteSupplier(sup, el)}
            />
          )}

          {activeSubPage === 'usage' && (
            <InventoryUsageView
              usageSection={usageSection}
              onChangeUsageSection={(next) => {
                setUsageSection(next);
                setCurrentPage(1);
              }}
              movements={filteredMovements}
              paginatedMovements={paginatedMovements}
              recipes={filteredRecipes}
              paginatedRecipes={paginatedRecipes}
              canvasRef={canvasRef}
              onLogUsage={() => setDrawer({ kind: 'usage_log' })}
              onEditRecipe={(rec) => setDrawer({ kind: 'recipe_edit', recipe: rec })}
            />
          )}

          {activeSubPage === 'audit' && (
            <InventoryAuditView
              audits={filteredAudits}
              paginatedAudits={paginatedAudits}
              activeAudit={activeAudit}
              savingAudit={isSubmitting}
              canvasRef={canvasRef}
              onOpenAudit={(a) => setActiveAuditId(a ? a._id : null)}
              onStartAudit={() => setDrawer({ kind: 'audit_start' })}
              onSaveAuditDraft={handleSaveAuditDraft}
              onFinalizeAudit={requestFinalizeAudit}
              onCancelAudit={requestCancelAudit}
            />
          )}

          {/* Single Floating Bulk Selection Bar (Catalog only) */}
          {activeSubPage === 'catalog' && selectedProductIds.length > 0 && (
            <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 salon-liquid-glass rounded-2xl px-3.5 py-2 flex items-center gap-2.5 shadow-lg">
              <span className="text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                {selectedProductIds.length} selected
              </span>
              <div className="w-px h-4 bg-slate-300/80 dark:bg-white/15" />
              <button
                type="button"
                onClick={() => setDrawer({ kind: 'bulk_update' })}
                className="h-7 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Bulk Update
              </button>
              <button
                type="button"
                onClick={(e) => requestBulkDelete(e.currentTarget)}
                className="h-7 px-2.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 text-rose-600 dark:text-rose-300 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove
              </button>
              <button
                type="button"
                onClick={() => setSelectedProductIds([])}
                aria-label="Clear selection"
                className="w-7 h-7 rounded-lg text-slate-500 hover:bg-slate-200/70 dark:text-zinc-400 dark:hover:bg-white/10 inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Unified Adaptive Split Inspector (glass for forms/actions, slate for read-only detail views) */}
        <SalonSplitInspector
          isOpen={drawer !== null}
          panelKey={drawer ? `${drawer.kind}-${'productId' in drawer ? drawer.productId : 'orderId' in drawer ? drawer.orderId : 'active'}` : null}
          onClose={() => setDrawer(null)}
          surface="glass"
          size="standard"
          ariaLabel="Inventory Inspector"
        >
          {drawer?.kind === 'product_inspect' && inspectedProduct && (
            <ProductInspectorDrawer
              product={inspectedProduct}
              movements={inspectedMovements}
              movementsLoading={inspectedMovementsLoading}
              onOrderQty={stats.onOrderUnitsMap?.[inspectedProduct._id] || 0}
              onClose={() => setDrawer(null)}
              onEdit={(p) => setDrawer({ kind: 'product_edit', product: p })}
              onAdjustStock={(p) => setDrawer({ kind: 'stock_adjust', product: p })}
              onCreatePo={(p) =>
                setDrawer({ kind: 'po_create', supplierId: p.supplierId, products: [p] })
              }
              onSellInPos={onNavigateToPOS}
              onDelete={requestDeleteProduct}
            />
          )}

          {(drawer?.kind === 'product_create' || drawer?.kind === 'product_edit') && (
            <ProductFormDrawer
              mode={drawer.kind === 'product_create' ? 'create' : 'edit'}
              initialProduct={drawer.kind === 'product_edit' ? drawer.product : null}
              categories={categories}
              suppliers={suppliers}
              isSubmitting={isSubmitting}
              onClose={() => setDrawer(null)}
              onSubmit={handleSaveProduct}
            />
          )}

          {drawer?.kind === 'stock_adjust' && (
            <StockAdjustDrawer
              product={drawer.product}
              isSubmitting={isSubmitting}
              onClose={() => setDrawer(null)}
              onSubmit={(payload) => handleAdjustStock(drawer.product, payload)}
            />
          )}

          {drawer?.kind === 'po_create' && (
            <PurchaseOrderFormDrawer
              products={products}
              suppliers={suppliers}
              onOrderMap={stats.onOrderUnitsMap || {}}
              initialSupplierId={drawer.supplierId}
              initialProducts={drawer.products}
              isSubmitting={isSubmitting}
              onClose={() => setDrawer(null)}
              onSubmit={handleCreatePo}
            />
          )}

          {drawer?.kind === 'po_inspect' && inspectedOrder && (
            <PurchaseOrderInspectorDrawer
              order={inspectedOrder}
              initialReceiveMode={drawer.receiveMode}
              isSubmitting={isSubmitting}
              onClose={() => setDrawer(null)}
              onUpdateStatus={handleUpdatePoStatus}
              onReceiveGrn={handleReceiveGrn}
            />
          )}

          {drawer?.kind === 'supplier_form' && (
            <SupplierFormDrawer
              initialSupplier={drawer.supplier}
              isSubmitting={isSubmitting}
              onClose={() => setDrawer(null)}
              onSubmit={handleSaveSupplier}
            />
          )}

          {drawer?.kind === 'usage_log' && (
            <UsageLogDrawer
              products={products}
              staffList={staffList}
              isSubmitting={isSubmitting}
              onClose={() => setDrawer(null)}
              onSubmit={handleLogUsage}
            />
          )}

          {drawer?.kind === 'recipe_edit' && (
            <ServiceRecipeDrawer
              recipe={drawer.recipe}
              products={products}
              isSubmitting={isSubmitting}
              onClose={() => setDrawer(null)}
              onSubmit={handleSaveRecipe}
            />
          )}

          {drawer?.kind === 'audit_start' && (
            <StartAuditDrawer
              categories={categories}
              isSubmitting={isSubmitting}
              onClose={() => setDrawer(null)}
              onSubmit={handleStartAudit}
            />
          )}

          {drawer?.kind === 'bulk_update' && (
            <BulkUpdateDrawer
              selectedCount={selectedProductIds.length}
              categories={categories}
              isSubmitting={isSubmitting}
              onClose={() => setDrawer(null)}
              onSubmit={handleBulkUpdate}
            />
          )}

          {drawer?.kind === 'categories' && (
            <CategoryManagerDrawer
              categories={categories}
              products={products}
              isSubmitting={isSubmitting}
              onClose={() => setDrawer(null)}
              onSaveCategories={handleSaveCategories}
            />
          )}
        </SalonSplitInspector>
        </div>
      </MotionConfig>

      {/* ── 3. Reorder & Expiry Watchlist Popover ────────────────────────── */}
      <TahoeAnchoredPopover
        open={watchlistOpen}
        onClose={() => setWatchlistOpen(false)}
        anchorEl={watchlistAnchorEl}
        preferredPlacement="bottom-end"
        width={340}
        maxHeight={420}
        ariaLabel="Reorder and Expiry Watchlist"
      >
        <div className="p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                Reorder & Expiry Watchlist
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                {watchlistItems.length} {watchlistItems.length === 1 ? 'SKU needs' : 'SKUs need'} attention
              </p>
            </div>
            {watchlistItems.length > 0 && (
              <button
                type="button"
                onClick={handleCreateWatchlistPo}
                className="h-7 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
              >
                <Truck className="w-3 h-3" />
                Create Draft PO
              </button>
            )}
          </div>

          {watchlistItems.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500 dark:text-zinc-400">
              All branch SKUs are above reorder point with no near-expiry risk.
            </div>
          ) : (
            <div className="space-y-1.5 max-h-[280px] overflow-y-auto pr-0.5">
              {watchlistItems.slice(0, 15).map((item) => {
                const stockMeta = getStockVisualMeta(item.stockLevel, item.lowStockThreshold, item.parLevel);
                const expMeta = getExpiryMeta(item.expiryDate);
                return (
                  <button
                    key={item._id}
                    type="button"
                    onClick={() => {
                      setWatchlistOpen(false);
                      setActiveSubPage('catalog');
                      setDrawer({ kind: 'product_inspect', productId: item._id });
                    }}
                    className="w-full text-left p-2.5 rounded-xl bg-white/75 dark:bg-white/[0.04] hover:bg-white dark:hover:bg-white/[0.08] border border-slate-200/75 dark:border-white/10 transition-colors cursor-pointer flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900 dark:text-white leading-snug">
                        {item.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 flex items-center gap-1.5 flex-wrap mt-0.5">
                        <span className="tabular-nums">
                          {item.stockLevel} / {item.lowStockThreshold} min
                        </span>
                        {expMeta && (expMeta.status === 'expired' || expMeta.status === 'soon') && (
                          <span className={`px-1.5 py-0.2 rounded-full text-[10px] border ${expMeta.cls}`}>
                            {expMeta.label}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium border shrink-0 ${stockMeta.badgeCls}`}>
                      {stockMeta.label}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </TahoeAnchoredPopover>

      {/* ── 4. Anchored Confirmation Popover & Liquid Glass Notice Toast ─── */}
      <SalonConfirmDialog
        open={confirmState !== null}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        confirmLabel={confirmState?.confirmLabel || 'Confirm'}
        tone={confirmState?.tone || 'danger'}
        anchorEl={confirmState?.anchorEl || null}
        isBusy={confirmBusy}
        onCancel={() => !confirmBusy && setConfirmState(null)}
        onConfirm={async () => {
          if (!confirmState) return;
          setConfirmBusy(true);
          try {
            await confirmState.action();
            setConfirmState(null);
          } catch (err: unknown) {
            notify(err instanceof Error ? err.message : 'Action failed', 'error');
          } finally {
            setConfirmBusy(false);
          }
        }}
      />

      <SalonNoticeToast notice={notice} onDismiss={() => setNotice(null)} />
    </div>
  );
};
