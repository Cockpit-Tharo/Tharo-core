'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import {
  ArrowLeftRight,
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
  Settings2,
  SlidersHorizontal,
  Tag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { Tenant } from '@/types';
import {
  buildSalonCacheKey,
  getSalonCached,
  setSalonCached,
} from '../shared/salonDataCache';
import {
  SalonInventoryBatch,
  SalonInventorySettings,
  SalonInventoryStats,
  SalonProduct,
  SalonProductStatistics,
  SalonPurchaseOrder,
  SalonPurchaseOrderStatus,
  SalonRetailEconomics,
  SalonServiceConsumable,
  SalonServiceRecipeSummary,
  SalonStockAudit,
  SalonStockAuditEntry,
  SalonStockMovementRecord,
  SalonSupplier,
} from '@/types/salon';
import { apiClient, getAuthToken, getStoredTenantId, getVerifiedUserRole } from '@/lib/api';
import { useBranch } from '@/context/BranchContext';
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
  SalonFilterSortSection,
  SalonFiltersToggleButton,
  SalonListPagination,
  SalonSortState,
  SalonToolbarBar,
  SalonToolbarOverflowActionItem,
  SalonToolbarOverflowMenu,
  SalonToolbarPrimaryButton,
  SalonToolbarSearch,
  SalonViewMode,
  paginateSalonItems,
  toggleSalonSortState,
  useSalonDynamicPageSize,
  useSalonFilterController,
} from '../shared/SalonToolbarPrimitives';
import {
  AuditEntrySortField,
  AuditSortField,
  CatalogSortField,
  MovementSortField,
  OrderSortField,
  RecipeSortField,
  SupplierSortField,
} from './inventoryHelpers';
import { SalonSegmentedControl } from '../shared/SalonSegmentedControl';
import { SalonSplitInspector } from '../shared/SalonSplitInspector';
import {
  SalonDateFilterSection,
  SalonDateFilterState,
  createDefaultSalonDateFilterState,
  matchesSalonDateWindow,
  resolveActiveSalonDateWindow,
} from '../shared/SalonDateFilterSection';
import { SalonConfirmDialog, SalonNoticeToast } from '../shared/SalonConfirmPopover';
import { TahoeAnchoredPopover } from '@/components/shared/TahoeAnchoredPopover';
import {
  SalonAtlasFilterSection,
  appendAtlasViewOption,
  useSalonAnchorPage,
  useSalonAtlasReturnPulse,
  useSalonGridZoomGesture,
  useSalonScrollSelectedIntoView,
} from '../shared/SalonSemanticAtlas';
import { InventoryCatalogView } from './InventoryCatalogView';
import { InventoryOrdersView } from './InventoryOrdersView';
import { InventoryUsageView } from './InventoryUsageView';
import { InventoryAuditView } from './InventoryAuditView';
import {
  AddBatchPayload,
  AuditEntryInspectorDrawer,
  AuditScopeValue,
  AuditSessionInspectorDrawer,
  BulkUpdateDrawer,
  BulkUpdatePayload,
  CategoryManagerDrawer,
  CreatePoPayload,
  GrnReceivePayload,
  InventorySettingsDrawer,
  InventorySettingsPayload,
  MovementInspectorDrawer,
  ProductFormDrawer,
  ProductFormPayload,
  ProductInspectorDrawer,
  PurchaseOrderFormDrawer,
  PurchaseOrderInspectorDrawer,
  ServiceRecipeDrawer,
  ServiceRecipeInspectorDrawer,
  StaffOption,
  StartAuditDrawer,
  StockAdjustDrawer,
  StockAdjustPayload,
  StockTransferDrawer,
  StockTransferPayload,
  SupplierFormDrawer,
  SupplierFormPayload,
  SupplierInspectorDrawer,
  UsageLogDrawer,
  UsageLogPayload,
} from './InventoryDrawers';
import {
  DEFAULT_INVENTORY_CATEGORIES,
  DEFAULT_INVENTORY_SETTINGS,
  computeProductEconomics,
  exportRowsToCsv,
  formatInr,
  formatProductUnitSummary,
  formatShortDate,
  getExpiryMeta,
  getStockVisualMeta,
  round2,
} from './inventoryHelpers';
import { SalonDrilldownPayload } from '../shared/salonDrilldown';
import { SalonDrilldownFilterPill } from '../shared/SalonDrilldownFilterPill';

interface SalonInventoryViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  onNavigateToPOS?: (product?: SalonProduct) => void;
  onNavigateToExpenses?: () => void;
  onBack?: () => void;
  showKpiWidgets?: boolean;
  drilldown?: SalonDrilldownPayload<'inventory'> | null;
  onConsumeDrilldown?: () => void;
}

type InventorySubPage = 'catalog' | 'orders' | 'usage' | 'audit';

type ActiveDrawer =
  | null
  | { kind: 'product_inspect'; productId: string }
  | { kind: 'product_create' }
  | { kind: 'product_edit'; product: SalonProduct }
  | { kind: 'stock_adjust'; product: SalonProduct }
  | { kind: 'po_create'; supplierId?: string; products?: SalonProduct[] }
  | { kind: 'po_edit'; order: SalonPurchaseOrder }
  | { kind: 'po_inspect'; orderId: string; receiveMode?: boolean }
  | { kind: 'supplier_inspect'; supplierId: string }
  | { kind: 'supplier_form'; supplier?: SalonSupplier | null }
  | { kind: 'movement_inspect'; movementId: string }
  | { kind: 'usage_log' }
  | { kind: 'recipe_inspect'; recipeId: string }
  | { kind: 'recipe_edit'; recipe: SalonServiceRecipeSummary }
  | { kind: 'audit_inspect'; auditId: string }
  | { kind: 'audit_entry_inspect'; auditId: string; productId: string }
  | { kind: 'audit_start' }
  | { kind: 'stock_transfer'; initialProduct?: SalonProduct | null }
  | { kind: 'bulk_update' }
  | { kind: 'categories' }
  | { kind: 'settings' };

interface ConfirmState {
  title: string;
  description: string;
  confirmLabel: string;
  tone: 'danger' | 'primary';
  anchorEl?: HTMLElement | null;
  anchorRect?: DOMRect | null;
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

export const SalonInventoryView: React.FC<SalonInventoryViewProps> = ({
  tenant,
  onNavigateToPOS,
  showKpiWidgets = true,
  drilldown,
  onConsumeDrilldown,
}) => {
  const [activeDrilldownLabel, setActiveDrilldownLabel] = useState<string | null>(null);
  const { branches, selectedBranchId, authUserProfile } = useBranch();
  const canTransferStock = ['SUPER_ADMIN', 'TENANT_ADMIN', 'MANAGER', 'OWNER'].includes(
    (authUserProfile?.role || getVerifiedUserRole() || '').toUpperCase()
  );
  const tenantCacheId = tenant?.id || tenant?.slug;
  const productsCacheKey = buildSalonCacheKey(tenantCacheId, '/api/salon/products', selectedBranchId);
  const invStatsCacheKey = buildSalonCacheKey(tenantCacheId, '/api/salon/inventory/stats', selectedBranchId);
  const invSettingsCacheKey = buildSalonCacheKey(tenantCacheId, '/api/salon/inventory/settings', selectedBranchId);
  const invSuppliersCacheKey = buildSalonCacheKey(tenantCacheId, '/api/salon/inventory/suppliers', selectedBranchId);
  const invPoCacheKey = buildSalonCacheKey(tenantCacheId, '/api/salon/inventory/purchase-orders', selectedBranchId);
  const staffCacheKey = buildSalonCacheKey(tenantCacheId, '/api/salon/staff', selectedBranchId);
  const cachedInitialProducts = getSalonCached<SalonProduct[]>(productsCacheKey);
  // ── Core Domain State ──────────────────────────────────────────────────────
  const [activeSubPage, setActiveSubPage] = useState<InventorySubPage>('catalog');
  const [ordersSection, setOrdersSection] = useState<'purchase_orders' | 'suppliers'>('purchase_orders');
  const [usageSection, setUsageSection] = useState<'ledger' | 'recipes'>('ledger');
  const [viewMode, setViewMode] = useState<SalonViewMode>('table');

  const [products, setProducts] = useState<SalonProduct[]>(() => cachedInitialProducts || []);
  const [stats, setStats] = useState<SalonInventoryStats>(
    () => getSalonCached<SalonInventoryStats>(invStatsCacheKey) || EMPTY_STATS
  );
  const [settings, setSettings] = useState<SalonInventorySettings | null>(
    () => getSalonCached<SalonInventorySettings>(invSettingsCacheKey) || null
  );
  const [suppliers, setSuppliers] = useState<SalonSupplier[]>(
    () => getSalonCached<SalonSupplier[]>(invSuppliersCacheKey) || []
  );
  const [purchaseOrders, setPurchaseOrders] = useState<SalonPurchaseOrder[]>(
    () => getSalonCached<SalonPurchaseOrder[]>(invPoCacheKey) || []
  );
  const [movements, setMovements] = useState<SalonStockMovementRecord[]>([]);
  const [recipes, setRecipes] = useState<SalonServiceRecipeSummary[]>([]);
  const [audits, setAudits] = useState<SalonStockAudit[]>([]);
  const [staffList, setStaffList] = useState<StaffOption[]>(
    () => getSalonCached<StaffOption[]>(staffCacheKey) || []
  );

  const [loading, setLoading] = useState(() => !cachedInitialProducts);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // ── Active Drawer, Inspector & Selection State ─────────────────────────────
  const [drawer, setDrawer] = useState<ActiveDrawer>(null);
  const [inspectedMovements, setInspectedMovements] = useState<SalonStockMovementRecord[]>([]);
  const [inspectedMovementsLoading, setInspectedMovementsLoading] = useState(false);
  const [inspectedBatches, setInspectedBatches] = useState<SalonInventoryBatch[]>([]);
  const [inspectedBatchesLoading, setInspectedBatchesLoading] = useState(false);
  const [inspectedStats, setInspectedStats] = useState<SalonProductStatistics | undefined>(undefined);
  const [inspectedEconomics, setInspectedEconomics] = useState<SalonRetailEconomics | undefined>(undefined);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [activeAuditId, setActiveAuditId] = useState<string | null>(null);
  const [auditDraftId, setAuditDraftId] = useState<string | null>(null);
  const [auditDraftEntries, setAuditDraftEntries] = useState<SalonStockAuditEntry[]>([]);
  const [auditCountFilter, setAuditCountFilter] = useState<string>('');
  const [watchlistOpen, setWatchlistOpen] = useState(false);
  const [watchlistAnchorEl, setWatchlistAnchorEl] = useState<HTMLElement | null>(null);
  const [referenceNowMs, setReferenceNowMs] = useState<number>(() => Date.now());

  // ── Feedback & Confirmation State ──────────────────────────────────────────
  const [notice, setNotice] = useState<{ id?: string; message: string; tone?: 'info' | 'success' | 'error' } | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // ── Filters, Search & Sort State ───────────────────────────────────────────
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  const [debouncedAuditCountFilter, setDebouncedAuditCountFilter] = useState('');
  const [dateFilter, setDateFilter] = useState<SalonDateFilterState>(() =>
    createDefaultSalonDateFilterState()
  );

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearchQuery(searchQuery), 180);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedAuditCountFilter(auditCountFilter), 180);
    return () => window.clearTimeout(timer);
  }, [auditCountFilter]);

  const effectiveSearchQuery = searchQuery === '' ? '' : debouncedSearchQuery;
  const effectiveAuditCountFilter = auditCountFilter === '' ? '' : debouncedAuditCountFilter;
  const [channelFilter, setChannelFilter] = useState<'all' | 'Retail' | 'Professional_Supply'>('all');
  const [stockFilter, setStockFilter] = useState<
    'all' | 'healthy' | 'low' | 'out' | 'expiring_soon' | 'expired' | 'risk' | 'dead_stock'
  >('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [supplierFilter, setSupplierFilter] = useState<string>('all');
  const [catalogSort, setCatalogSort] = useState<SalonSortState<CatalogSortField>>({ field: 'name', direction: 'asc' });
  const [orderSort, setOrderSort] = useState<SalonSortState<OrderSortField>>({ field: 'po', direction: 'desc' });
  const [supplierSort, setSupplierSort] = useState<SalonSortState<SupplierSortField>>({ field: 'name', direction: 'asc' });
  const [movementSort, setMovementSort] = useState<SalonSortState<MovementSortField>>({ field: 'date', direction: 'desc' });
  const [recipeSort, setRecipeSort] = useState<SalonSortState<RecipeSortField>>({ field: 'name', direction: 'asc' });
  const [auditSort, setAuditSort] = useState<SalonSortState<AuditSortField>>({ field: 'date', direction: 'desc' });
  const [auditEntrySort, setAuditEntrySort] = useState<SalonSortState<AuditEntrySortField>>({ field: 'name', direction: 'asc' });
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
    const hasCached = Boolean(getSalonCached<SalonProduct[]>(productsCacheKey));
    if (!silent && !hasCached) setLoading(true);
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
        setSalonCached(productsCacheKey, prodRes.value.products);
        setProducts(prodRes.value.products);
      } else if (prodRes.status === 'rejected') {
        notify(prodRes.reason instanceof Error ? prodRes.reason.message : 'Unable to load salon inventory', 'error');
      }
      if (statsRes.status === 'fulfilled' && statsRes.value?.success && statsRes.value.stats) {
        setSalonCached(invStatsCacheKey, statsRes.value.stats);
        setStats(statsRes.value.stats);
      }
      if (settingsRes.status === 'fulfilled' && settingsRes.value?.success && settingsRes.value.settings) {
        setSalonCached(invSettingsCacheKey, settingsRes.value.settings);
        setSettings(settingsRes.value.settings);
      }
      if (supRes.status === 'fulfilled' && supRes.value?.success && Array.isArray(supRes.value.suppliers)) {
        setSalonCached(invSuppliersCacheKey, supRes.value.suppliers);
        setSuppliers(supRes.value.suppliers);
      }
      if (poRes.status === 'fulfilled' && poRes.value?.success && Array.isArray(poRes.value.purchaseOrders)) {
        setSalonCached(invPoCacheKey, poRes.value.purchaseOrders);
        setPurchaseOrders(poRes.value.purchaseOrders);
      }
      setReferenceNowMs(Date.now());
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, [notify, productsCacheKey, invStatsCacheKey, invSettingsCacheKey, invSuppliersCacheKey, invPoCacheKey]);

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
      setSalonCached(staffCacheKey, staffRes.value.staff);
      setStaffList(staffRes.value.staff);
    }
  }, [staffCacheKey]);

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

  // Load uncapped product ledger + active batch lots when inspecting a product
  const inspectedProductId = drawer?.kind === 'product_inspect' ? drawer.productId : null;
  const fetchInspectedDetails = useCallback((pid: string) => {
    let active = true;
    setInspectedMovementsLoading(true);
    setInspectedBatchesLoading(true);
    Promise.allSettled([
      apiClient<{ success: boolean; history: SalonStockMovementRecord[] }>(
        `/api/salon/products/${pid}/history`
      ),
      apiClient<{
        success: boolean;
        batches: SalonInventoryBatch[];
        statistics?: SalonProductStatistics;
        economics?: SalonRetailEconomics;
      }>(`/api/salon/inventory/products/${pid}/batches`),
    ])
      .then(([histRes, batchRes]) => {
        if (!active) return;
        if (histRes.status === 'fulfilled' && histRes.value?.success && Array.isArray(histRes.value.history)) {
          setInspectedMovements(histRes.value.history);
        } else {
          setInspectedMovements([]);
        }
        if (batchRes.status === 'fulfilled' && batchRes.value?.success) {
          setInspectedBatches(Array.isArray(batchRes.value.batches) ? batchRes.value.batches : []);
          setInspectedStats(batchRes.value.statistics);
          setInspectedEconomics(batchRes.value.economics);
        } else {
          setInspectedBatches([]);
          setInspectedStats(undefined);
          setInspectedEconomics(undefined);
        }
      })
      .finally(() => {
        if (active) {
          setInspectedMovementsLoading(false);
          setInspectedBatchesLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!inspectedProductId) return;
    let cancelFetch: (() => void) | null = null;
    const timer = window.setTimeout(() => {
      cancelFetch = fetchInspectedDetails(inspectedProductId);
    }, 0);
    return () => {
      window.clearTimeout(timer);
      if (cancelFetch) cancelFetch();
    };
  }, [inspectedProductId, products, fetchInspectedDetails]);

  // ── Derived Categories & Watchlist ─────────────────────────────────────────
  const categories = useMemo(() => {
    const configured =
      settings?.customCategories && settings.customCategories.length > 0
        ? settings.customCategories
        : DEFAULT_INVENTORY_CATEGORIES;
    const fromProducts = products.map((p) => (p.subCategory || '').trim() || 'General');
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

  const activeDateWindow = useMemo(
    () => resolveActiveSalonDateWindow(dateFilter),
    [dateFilter]
  );

  // ── Filtered Lists for All 4 Sub-Pages ─────────────────────────────────────
  const filteredProducts = useMemo(() => {
    const q = effectiveSearchQuery.trim().toLowerCase();
    const now = referenceNowMs;
    const soonLimit = now + 30 * 24 * 60 * 60 * 1000;

    return products
      .filter((p) => {
        if (channelFilter !== 'all' && p.category !== channelFilter) return false;
        if (categoryFilter !== 'all' && ((p.subCategory || '').trim() || 'General') !== categoryFilter) {
          return false;
        }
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
        if (stockFilter === 'risk') {
          const isLowOrOut = p.stockLevel <= p.lowStockThreshold;
          const ms = p.expiryDate ? new Date(p.expiryDate).getTime() : NaN;
          const isExpRisk = !Number.isNaN(ms) && ms <= soonLimit;
          if (!isLowOrOut && !isExpRisk) return false;
        }
        if (stockFilter === 'dead_stock' && p.analytics?.velocityStatus !== 'dead_stock') return false;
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
        const dir = catalogSort.direction === 'asc' ? 1 : -1;
        if (catalogSort.field === 'stock') {
          return (a.stockLevel - b.stockLevel) * dir || a.name.localeCompare(b.name);
        }
        if (catalogSort.field === 'value') {
          return (a.stockLevel * a.costPrice - b.stockLevel * b.costPrice) * dir || a.name.localeCompare(b.name);
        }
        if (catalogSort.field === 'price') {
          const aVal = a.category === 'Retail' ? a.price : a.costPrice;
          const bVal = b.category === 'Retail' ? b.price : b.costPrice;
          return ((aVal || 0) - (bVal || 0)) * dir || a.name.localeCompare(b.name);
        }
        if (catalogSort.field === 'channel') {
          return (a.category || '').localeCompare(b.category || '') * dir || a.name.localeCompare(b.name);
        }
        if (catalogSort.field === 'sku') {
          return (a.sku || '').localeCompare(b.sku || '') * dir || a.name.localeCompare(b.name);
        }
        if (catalogSort.field === 'expiry') {
          const fallback = catalogSort.direction === 'asc' ? Number.MAX_SAFE_INTEGER : Number.MIN_SAFE_INTEGER;
          const aMs = a.expiryDate ? new Date(a.expiryDate).getTime() : fallback;
          const bMs = b.expiryDate ? new Date(b.expiryDate).getTime() : fallback;
          return (aMs - bMs) * dir || a.name.localeCompare(b.name);
        }
        return a.name.localeCompare(b.name) * dir;
      });
  }, [
    products,
    channelFilter,
    categoryFilter,
    supplierFilter,
    stockFilter,
    effectiveSearchQuery,
    catalogSort,
    referenceNowMs,
  ]);

  const filteredOrders = useMemo(() => {
    const q = effectiveSearchQuery.trim().toLowerCase();
    const dir = orderSort.direction === 'asc' ? 1 : -1;
    return purchaseOrders
      .filter((po) => {
        if (poStatusFilter !== 'all' && po.status !== poStatusFilter) return false;
        if (activeDateWindow && !matchesSalonDateWindow(po.createdAt, activeDateWindow)) return false;
        if (q) {
          const hay = `${po.poNumber} ${po.supplierName} ${po.items.map((i) => i.productName).join(' ')}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (orderSort.field === 'total') return ((a.totalAmount || 0) - (b.totalAmount || 0)) * dir;
        if (orderSort.field === 'status') return (a.status || '').localeCompare(b.status || '') * dir;
        if (orderSort.field === 'eta') {
          const aMs = a.expectedDeliveryDate ? new Date(a.expectedDeliveryDate).getTime() : 0;
          const bMs = b.expectedDeliveryDate ? new Date(b.expectedDeliveryDate).getTime() : 0;
          return (aMs - bMs) * dir;
        }
        return (a.poNumber || '').localeCompare(b.poNumber || '') * dir;
      });
  }, [purchaseOrders, poStatusFilter, activeDateWindow, effectiveSearchQuery, orderSort]);

  const filteredSuppliers = useMemo(() => {
    const q = effectiveSearchQuery.trim().toLowerCase();
    const dir = supplierSort.direction === 'asc' ? 1 : -1;
    return suppliers
      .filter((s) => {
        if (!q) return true;
        const hay = `${s.name} ${s.contactPerson || ''} ${s.phone || ''} ${s.gstin || ''} ${s.email || ''}`.toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => {
        if (supplierSort.field === 'leadTime') {
          return ((a.leadTimeDays || 0) - (b.leadTimeDays || 0)) * dir || a.name.localeCompare(b.name);
        }
        return a.name.localeCompare(b.name) * dir;
      });
  }, [suppliers, effectiveSearchQuery, supplierSort]);

  const filteredMovements = useMemo(() => {
    const q = effectiveSearchQuery.trim().toLowerCase();
    const dir = movementSort.direction === 'asc' ? 1 : -1;
    return movements
      .filter((m) => {
        if (movementTypeFilter !== 'all' && m.type !== movementTypeFilter) return false;
        if (activeDateWindow && !matchesSalonDateWindow(m.createdAt, activeDateWindow)) return false;
        if (q) {
          const hay = `${m.productName || ''} ${m.sku || ''} ${m.reason || ''} ${m.performedBy || ''} ${m.staffName || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (movementSort.field === 'product') return (a.productName || '').localeCompare(b.productName || '') * dir;
        if (movementSort.field === 'type') return (a.type || '').localeCompare(b.type || '') * dir;
        if (movementSort.field === 'delta') return ((a.delta || 0) - (b.delta || 0)) * dir;
        if (movementSort.field === 'cost') return ((a.totalCostImpact || 0) - (b.totalCostImpact || 0)) * dir;
        return (new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()) * dir;
      });
  }, [movements, movementTypeFilter, activeDateWindow, effectiveSearchQuery, movementSort]);

  const filteredRecipes = useMemo(() => {
    const q = effectiveSearchQuery.trim().toLowerCase();
    const dir = recipeSort.direction === 'asc' ? 1 : -1;
    return recipes
      .filter((r) => {
        if (!q) return true;
        const hay = `${r.name} ${r.category || ''} ${(r.consumables || []).map((c) => c.productName).join(' ')}`.toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => {
        if (recipeSort.field === 'category') return (a.category || '').localeCompare(b.category || '') * dir || a.name.localeCompare(b.name);
        if (recipeSort.field === 'count') return ((a.consumables || []).length - (b.consumables || []).length) * dir || a.name.localeCompare(b.name);
        return a.name.localeCompare(b.name) * dir;
      });
  }, [recipes, effectiveSearchQuery, recipeSort]);

  const filteredAudits = useMemo(() => {
    const q = effectiveSearchQuery.trim().toLowerCase();
    const dir = auditSort.direction === 'asc' ? 1 : -1;
    return audits
      .filter((a) => {
        if (auditStatusFilter !== 'all' && a.status !== auditStatusFilter) return false;
        if (activeDateWindow && !matchesSalonDateWindow(a.createdAt, activeDateWindow)) return false;
        if (q) {
          const hay = `${a.auditCode} ${a.scope} ${a.notes || ''} ${a.performedBy || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (auditSort.field === 'code') return (a.auditCode || '').localeCompare(b.auditCode || '') * dir;
        if (auditSort.field === 'status') return (a.status || '').localeCompare(b.status || '') * dir;
        if (auditSort.field === 'variance') return ((a.totalVarianceValue || 0) - (b.totalVarianceValue || 0)) * dir;
        return (new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()) * dir;
      });
  }, [audits, auditStatusFilter, activeDateWindow, effectiveSearchQuery, auditSort]);

  const activeAudit = activeAuditId ? audits.find((a) => a._id === activeAuditId) || null : null;
  const isAuditSheetOpen = activeSubPage === 'audit' && Boolean(activeAudit);

  const effectiveAuditEntries = useMemo(() => {
    if (!activeAudit) return [];
    if (auditDraftId === activeAudit._id && auditDraftEntries.length > 0) return auditDraftEntries;
    return activeAudit.entries || [];
  }, [activeAudit, auditDraftId, auditDraftEntries]);

  const productBarcodeMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of products) {
      if (p.barcode) map.set(p._id, p.barcode.toLowerCase());
    }
    return map;
  }, [products]);

  const filteredAuditEntries = useMemo(() => {
    const q = effectiveAuditCountFilter.trim().toLowerCase();
    const dir = auditEntrySort.direction === 'asc' ? 1 : -1;
    const base = !q
      ? effectiveAuditEntries
      : effectiveAuditEntries.filter(
          (e) =>
            e.productName.toLowerCase().includes(q) ||
            e.sku.toLowerCase().includes(q) ||
            (productBarcodeMap.get(e.productId) || '').includes(q)
        );
    return [...base].sort((a, b) => {
      if (auditEntrySort.field === 'systemQty') return ((a.systemQty || 0) - (b.systemQty || 0)) * dir;
      if (auditEntrySort.field === 'countedQty') return ((a.countedQty || 0) - (b.countedQty || 0)) * dir;
      if (auditEntrySort.field === 'varianceQty') return ((a.varianceQty || 0) - (b.varianceQty || 0)) * dir;
      if (auditEntrySort.field === 'varianceValue') return ((a.varianceValue || 0) - (b.varianceValue || 0)) * dir;
      return (a.productName || '').localeCompare(b.productName || '') * dir;
    });
  }, [effectiveAuditEntries, effectiveAuditCountFilter, auditEntrySort, productBarcodeMap]);

  const handleUpdateAuditEntry = useCallback(
    (productId: string, patch: Partial<SalonStockAuditEntry>) => {
      if (!activeAudit) return;
      const base = auditDraftId === activeAudit._id ? auditDraftEntries : activeAudit.entries || [];
      const next = base.map((entry) => {
        if (entry.productId !== productId) return entry;
        const merged = { ...entry, ...patch };
        const counted = Math.max(0, Number(merged.countedQty || 0));
        const varianceQty = Math.round((counted - Number(entry.systemQty || 0)) * 100) / 100;
        const varianceValue = Math.round(varianceQty * Number(entry.unitCost || 0) * 100) / 100;
        return {
          ...merged,
          countedQty: counted,
          varianceQty,
          varianceValue,
          reason: varianceQty === 0 ? '' : merged.reason || 'Counting Correction',
        };
      });
      setAuditDraftId(activeAudit._id);
      setAuditDraftEntries(next);
    },
    [activeAudit, auditDraftId, auditDraftEntries]
  );

  // Active list count for pagination
  const activeListCount = useMemo(() => {
    if (activeSubPage === 'catalog') return filteredProducts.length;
    if (activeSubPage === 'orders') {
      return ordersSection === 'purchase_orders' ? filteredOrders.length : filteredSuppliers.length;
    }
    if (activeSubPage === 'usage') {
      return usageSection === 'ledger' ? filteredMovements.length : filteredRecipes.length;
    }
    return activeAudit ? filteredAuditEntries.length : filteredAudits.length;
  }, [
    activeSubPage,
    ordersSection,
    usageSection,
    activeAudit,
    filteredAuditEntries.length,
    filteredProducts.length,
    filteredOrders.length,
    filteredSuppliers.length,
    filteredMovements.length,
    filteredRecipes.length,
    filteredAudits.length,
  ]);

  // ── Dynamic Page Size & Anchor Pagination ──────────────────────────────────
  const invExtraTopOffset =
    activeSubPage === 'orders' || activeSubPage === 'usage'
      ? 44
      : activeSubPage === 'audit' && activeAudit
      ? 84
      : 0;

  const dynamicPageSize = useSalonDynamicPageSize({
    containerRef: canvasRef,
    viewMode: activeSubPage === 'catalog' ? viewMode : 'table',
    isFilterRailDocked: filterCtrl.isInlineDocked,
    isRightInspectorOpen: filterCtrl.isRightDocked,
    rightInspectorSize: 'standard',
    hasKpiRow: showKpiWidgets,
    extraTopOffset: invExtraTopOffset,
    tableRowHeight: activeSubPage === 'catalog' ? 56 : 54,
    gridCardHeight: 204,
    mobileCardHeight: 112,
    maxGridCols: 4,
    rowFillTolerance: 0.75,
    tableFillTolerance: 0.85,
    deterministicTransition: true,
    gridBreakpoints: CATALOG_GRID_BREAKPOINTS,
    minRows: 3,
    layoutKey: `${activeSubPage}-${ordersSection}-${usageSection}-${viewMode}-${activeAudit?._id || 'list'}`,
  });

  const activeItemsForAnchor = useMemo<Array<{ _id: string }>>(() => {
    if (activeSubPage === 'catalog') return filteredProducts;
    if (activeSubPage === 'orders') return ordersSection === 'purchase_orders' ? filteredOrders : filteredSuppliers;
    if (activeSubPage === 'usage') return usageSection === 'ledger' ? filteredMovements : filteredRecipes;
    return activeAudit ? [] : filteredAudits;
  }, [
    activeSubPage,
    ordersSection,
    usageSection,
    activeAudit,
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
      : drawer?.kind === 'po_edit'
      ? drawer.order._id
      : drawer?.kind === 'supplier_inspect'
      ? drawer.supplierId
      : drawer?.kind === 'movement_inspect'
      ? drawer.movementId
      : drawer?.kind === 'recipe_inspect'
      ? drawer.recipeId
      : drawer?.kind === 'audit_inspect'
      ? drawer.auditId
      : null;

  useSalonAnchorPage({
    items: activeItemsForAnchor,
    getItemId: (item) => item._id,
    activeId: activeAnchorId,
    pageSize: dynamicPageSize,
    currentPage,
    onPageChange: setCurrentPage,
    isActive: !activeAudit && !(activeSubPage === 'catalog' && viewMode === 'atlas'),
  });

  useSalonScrollSelectedIntoView(
    canvasRef,
    activeAnchorId,
    activeSubPage === 'catalog' && viewMode === 'grid'
  );

  // Reset page to 1 whenever filters, search, sort, or sub-page changes
  const filterResetKey = `${activeSubPage}|${ordersSection}|${usageSection}|${activeAuditId || ''}|${auditCountFilter}|${searchQuery}|${activeDateWindow?.startIso || ''}|${activeDateWindow?.endIso || ''}|${channelFilter}|${stockFilter}|${categoryFilter}|${supplierFilter}|${catalogSort.field}:${catalogSort.direction}|${orderSort.field}:${orderSort.direction}|${supplierSort.field}:${supplierSort.direction}|${movementSort.field}:${movementSort.direction}|${recipeSort.field}:${recipeSort.direction}|${auditSort.field}:${auditSort.direction}|${auditEntrySort.field}:${auditEntrySort.direction}|${poStatusFilter}|${movementTypeFilter}|${auditStatusFilter}`;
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

  const { pagedItems: paginatedProducts, safePage: safeProductsPage } = useMemo(
    () => paginateSalonItems(filteredProducts, currentPage, dynamicPageSize),
    [filteredProducts, currentPage, dynamicPageSize]
  );
  const { pagedItems: paginatedOrders, safePage: safeOrdersPage } = useMemo(
    () => paginateSalonItems(filteredOrders, currentPage, dynamicPageSize),
    [filteredOrders, currentPage, dynamicPageSize]
  );
  const { pagedItems: paginatedSuppliers, safePage: safeSuppliersPage } = useMemo(
    () => paginateSalonItems(filteredSuppliers, currentPage, dynamicPageSize),
    [filteredSuppliers, currentPage, dynamicPageSize]
  );
  const { pagedItems: paginatedMovements, safePage: safeMovementsPage } = useMemo(
    () => paginateSalonItems(filteredMovements, currentPage, dynamicPageSize),
    [filteredMovements, currentPage, dynamicPageSize]
  );
  const { pagedItems: paginatedRecipes, safePage: safeRecipesPage } = useMemo(
    () => paginateSalonItems(filteredRecipes, currentPage, dynamicPageSize),
    [filteredRecipes, currentPage, dynamicPageSize]
  );
  const { pagedItems: paginatedAudits, safePage: safeAuditsPage } = useMemo(
    () => paginateSalonItems(filteredAudits, currentPage, dynamicPageSize),
    [filteredAudits, currentPage, dynamicPageSize]
  );
  const { pagedItems: paginatedAuditEntries, safePage: safeAuditEntriesPage } = useMemo(
    () => paginateSalonItems(filteredAuditEntries, currentPage, dynamicPageSize),
    [filteredAuditEntries, currentPage, dynamicPageSize]
  );

  const safeInventoryPage =
    activeSubPage === 'catalog'
      ? safeProductsPage
      : activeSubPage === 'orders'
      ? ordersSection === 'purchase_orders'
        ? safeOrdersPage
        : safeSuppliersPage
      : activeSubPage === 'usage'
      ? usageSection === 'ledger'
        ? safeMovementsPage
        : safeRecipesPage
      : activeAudit
      ? safeAuditEntriesPage
      : safeAuditsPage;

  const catalogAtlasClusterCount = useMemo(
    () =>
      new Set(
        filteredProducts.map(
          (p) => `${p.category === 'Retail' ? 'Retail' : 'Backbar'} · ${(p.subCategory || '').trim() || 'General'}`
        )
      ).size,
    [filteredProducts]
  );

  // Active filter count badge (strictly scoped to active sub-page & section)
  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (activeSubPage === 'catalog') {
      if (channelFilter !== 'all') count++;
      if (stockFilter !== 'all') count++;
      if (categoryFilter !== 'all') count++;
      if (supplierFilter !== 'all') count++;
      if (catalogSort.field !== 'name' || catalogSort.direction !== 'asc') count++;
    } else if (activeSubPage === 'orders') {
      if (ordersSection === 'purchase_orders') {
        if (dateFilter.mode !== 'all') count++;
        if (poStatusFilter !== 'all') count++;
        if (orderSort.field !== 'po' || orderSort.direction !== 'desc') count++;
      } else if (supplierSort.field !== 'name' || supplierSort.direction !== 'asc') {
        count++;
      }
    } else if (activeSubPage === 'usage') {
      if (usageSection === 'ledger') {
        if (dateFilter.mode !== 'all') count++;
        if (movementTypeFilter !== 'all') count++;
        if (movementSort.field !== 'date' || movementSort.direction !== 'desc') count++;
      } else if (recipeSort.field !== 'name' || recipeSort.direction !== 'asc') {
        count++;
      }
    } else if (activeSubPage === 'audit') {
      if (activeAudit) {
        if (auditEntrySort.field !== 'name' || auditEntrySort.direction !== 'asc') count++;
      } else {
        if (dateFilter.mode !== 'all') count++;
        if (auditStatusFilter !== 'all') count++;
        if (auditSort.field !== 'date' || auditSort.direction !== 'desc') count++;
      }
    }
    return count;
  }, [
    dateFilter.mode,
    activeSubPage,
    ordersSection,
    usageSection,
    activeAudit,
    channelFilter,
    stockFilter,
    categoryFilter,
    supplierFilter,
    poStatusFilter,
    movementTypeFilter,
    auditStatusFilter,
    catalogSort,
    orderSort,
    supplierSort,
    movementSort,
    recipeSort,
    auditSort,
    auditEntrySort,
  ]);

  const handleResetFilters = useCallback(() => {
    setSearchQuery('');
    setAuditCountFilter('');
    setDateFilter(createDefaultSalonDateFilterState());
    setChannelFilter('all');
    setStockFilter('all');
    setCategoryFilter('all');
    setSupplierFilter('all');
    setCatalogSort({ field: 'name', direction: 'asc' });
    setOrderSort({ field: 'po', direction: 'desc' });
    setSupplierSort({ field: 'name', direction: 'asc' });
    setMovementSort({ field: 'date', direction: 'desc' });
    setRecipeSort({ field: 'name', direction: 'asc' });
    setAuditSort({ field: 'date', direction: 'desc' });
    setAuditEntrySort({ field: 'name', direction: 'asc' });
    setPoStatusFilter('all');
    setMovementTypeFilter('all');
    setAuditStatusFilter('all');
    setActiveDrilldownLabel(null);
  }, []);

  useEffect(() => {
    const openRiskAlerts = () => {
      setActiveSubPage('catalog');
      setStockFilter('risk');
      setCurrentPage(1);
      setWatchlistOpen(true);
      setActiveDrilldownLabel('Stock Alerts');
    };
    try {
      if (window.sessionStorage.getItem('tharo_salon_open_inventory_alerts') === 'true') {
        window.sessionStorage.removeItem('tharo_salon_open_inventory_alerts');
        openRiskAlerts();
      }
    } catch {}
    window.addEventListener('tharo-open-salon-inventory-alerts', openRiskAlerts);
    return () => window.removeEventListener('tharo-open-salon-inventory-alerts', openRiskAlerts);
  }, []);

  useEffect(() => {
    if (!drilldown) return;
    const timer = window.setTimeout(() => {
      if (drilldown.subPage) setActiveSubPage(drilldown.subPage);
      if (drilldown.ordersSection) setOrdersSection(drilldown.ordersSection);
      if (drilldown.channel) setChannelFilter(drilldown.channel);
      if (drilldown.stockFilter) setStockFilter(drilldown.stockFilter);
      if (drilldown.poStatus) setPoStatusFilter(drilldown.poStatus);
      if (drilldown.search !== undefined) setSearchQuery(drilldown.search);
      if (drilldown.openWatchlist) setWatchlistOpen(true);
      if (drilldown.orderId) {
        setActiveSubPage('orders');
        setOrdersSection('purchase_orders');
        setDrawer({ kind: 'po_inspect', orderId: drilldown.orderId });
      }
      setCurrentPage(1);
      setActiveDrilldownLabel(drilldown.label || null);
      onConsumeDrilldown?.();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [drilldown, onConsumeDrilldown]);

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

  const handleTransferStock = async (payload: StockTransferPayload) => {
    setIsSubmitting(true);
    try {
      const res = await apiClient<{
        success: boolean;
        transferCode?: string;
        transfers?: Array<{ productName: string; transferredQty: number }>;
        error?: string;
      }>('/api/salon/inventory/transfers', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (!res?.success) throw new Error(res?.error || 'Inter-branch transfer failed');
      const totalTransferred = (res.transfers || []).reduce(
        (sum, t) => sum + Number(t.transferredQty || 0),
        0
      );
      notify(
        `Transfer ${res.transferCode || ''} completed (${totalTransferred} units via FEFO)`.trim()
      );
      setDrawer(null);
      await refreshAll(true);
      broadcastInventoryMutation();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Unable to transfer stock', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const requestDeleteProduct = (
    product: SalonProduct,
    anchorEl?: HTMLElement | null,
    anchorRect?: DOMRect | null
  ) => {
    setConfirmState({
      title: `Remove ${product.name}?`,
      description: 'This SKU will be archived from active inventory while preserving historical invoices and ledger entries.',
      confirmLabel: 'Remove SKU',
      tone: 'danger',
      anchorEl,
      anchorRect,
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

  const requestCancelOrder = (
    order: SalonPurchaseOrder,
    anchorRect?: DOMRect | null
  ) => {
    setConfirmState({
      title: `Cancel ${order.poNumber}?`,
      description: 'Cancelling voids this purchase order so pending stock quantities are cleared.',
      confirmLabel: 'Cancel PO',
      tone: 'danger',
      anchorRect,
      action: async () => {
        await handleUpdatePoStatus(order._id, 'cancelled');
      },
    });
  };

  const requestDeleteOrder = (
    order: SalonPurchaseOrder,
    anchorRect?: DOMRect | null
  ) => {
    setConfirmState({
      title: `Delete ${order.poNumber}?`,
      description: 'Permanently removes this draft or cancelled purchase order record.',
      confirmLabel: 'Delete PO',
      tone: 'danger',
      anchorRect,
      action: async () => {
        const res = await apiClient<{ success: boolean; error?: string }>(
          `/api/salon/inventory/purchase-orders/${order._id}`,
          { method: 'DELETE' }
        );
        if (!res?.success) throw new Error(res?.error || 'Failed to delete purchase order');
        if (drawer?.kind === 'po_inspect' && drawer.orderId === order._id) {
          setDrawer(null);
        }
        notify(`${order.poNumber} deleted`);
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
        const idsToDelete = [...selectedProductIds];
        const batchSize = 4;
        const failedIds: string[] = [];
        let deletedCount = 0;
        for (let i = 0; i < idsToDelete.length; i += batchSize) {
          const chunk = idsToDelete.slice(i, i + batchSize);
          const results = await Promise.allSettled(
            chunk.map((id) => apiClient(`/api/salon/products/${id}`, { method: 'DELETE' }))
          );
          results.forEach((result, idx) => {
            if (result.status === 'fulfilled') {
              deletedCount += 1;
            } else {
              failedIds.push(chunk[idx]);
            }
          });
        }
        setSelectedProductIds(failedIds);
        setDrawer(null);
        if (failedIds.length > 0) {
          notify(
            `Removed ${deletedCount} SKU${deletedCount === 1 ? '' : 's'}; ${failedIds.length} failed to delete`,
            'error'
          );
        } else {
          notify(`Removed ${deletedCount} SKU${deletedCount === 1 ? '' : 's'}`);
        }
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

  const handleSaveInventorySettings = async (payload: InventorySettingsPayload) => {
    setIsSubmitting(true);
    try {
      const res = await apiClient<{ success: boolean; settings: SalonInventorySettings; error?: string }>(
        '/api/salon/inventory/settings',
        { method: 'PUT', body: JSON.stringify(payload) }
      );
      if (!res?.success) throw new Error(res?.error || 'Failed to save inventory policy');
      setSettings(res.settings);
      setDrawer(null);
      notify('Inventory accounting policy updated');
      await refreshAll(true);
      broadcastInventoryMutation();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Unable to save inventory policy', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddBatch = async (product: SalonProduct, payload: AddBatchPayload) => {
    setIsSubmitting(true);
    try {
      const res = await apiClient<{ success: boolean; error?: string }>(
        `/api/salon/inventory/products/${product._id}/batches`,
        { method: 'POST', body: JSON.stringify(payload) }
      );
      if (!res?.success) throw new Error(res?.error || 'Failed to receive batch lot');
      notify(`Batch received for ${product.name}`);
      await refreshAll(true);
      fetchInspectedDetails(product._id);
      broadcastInventoryMutation();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Unable to add batch lot', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleBatchStatus = async (batchId: string, nextStatus: 'active' | 'quarantined') => {
    setIsSubmitting(true);
    try {
      const res = await apiClient<{ success: boolean; error?: string }>(
        `/api/salon/inventory/batches/${batchId}`,
        { method: 'PATCH', body: JSON.stringify({ status: nextStatus }) }
      );
      if (!res?.success) throw new Error(res?.error || 'Failed to update batch status');
      notify(nextStatus === 'quarantined' ? 'Batch quarantined' : 'Batch restored');
      await refreshAll(true);
      if (inspectedProductId) fetchInspectedDetails(inspectedProductId);
      broadcastInventoryMutation();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Unable to update batch lot', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreatePo = async (payload: CreatePoPayload) => {
    setIsSubmitting(true);
    try {
      const res = await apiClient<{
        success: boolean;
        purchaseOrder: SalonPurchaseOrder;
        whatsappDispatched?: boolean;
        error?: string;
      }>(
        '/api/salon/inventory/purchase-orders',
        { method: 'POST', body: JSON.stringify(payload) }
      );
      if (!res?.success) throw new Error(res?.error || 'Failed to create purchase order');
      notify(
        res.whatsappDispatched
          ? `Created ${res.purchaseOrder.poNumber} & sent PDF via WhatsApp`
          : `Created ${res.purchaseOrder.poNumber}`
      );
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

  const handleUpdatePo = async (orderId: string, payload: CreatePoPayload) => {
    setIsSubmitting(true);
    try {
      const res = await apiClient<{
        success: boolean;
        purchaseOrder: SalonPurchaseOrder;
        whatsappDispatched?: boolean;
        error?: string;
      }>(
        `/api/salon/inventory/purchase-orders/${orderId}`,
        { method: 'PUT', body: JSON.stringify(payload) }
      );
      if (!res?.success) throw new Error(res?.error || 'Failed to update purchase order');
      notify(
        res.whatsappDispatched
          ? `Updated ${res.purchaseOrder.poNumber} & sent PDF via WhatsApp`
          : `Updated ${res.purchaseOrder.poNumber}`
      );
      setDrawer({ kind: 'po_inspect', orderId: res.purchaseOrder._id });
      await refreshAll(true);
      broadcastInventoryMutation();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Unable to update purchase order', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdatePoStatus = async (orderId: string, status: 'ordered' | 'cancelled') => {
    setIsSubmitting(true);
    try {
      const res = await apiClient<{
        success: boolean;
        purchaseOrder: SalonPurchaseOrder;
        whatsappDispatched?: boolean;
        error?: string;
      }>(
        `/api/salon/inventory/purchase-orders/${orderId}`,
        { method: 'PUT', body: JSON.stringify({ status }) }
      );
      if (!res?.success) throw new Error(res?.error || 'Failed to update purchase order');
      notify(
        status === 'ordered' && res.whatsappDispatched
          ? `${res.purchaseOrder.poNumber} sent to supplier on WhatsApp`
          : `${res.purchaseOrder.poNumber} marked as ${status === 'ordered' ? 'Sent' : 'Cancelled'}`
      );
      await refreshAll(true);
      broadcastInventoryMutation();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Unable to update purchase order', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSendPoWhatsapp = async (order: SalonPurchaseOrder) => {
    setIsSubmitting(true);
    try {
      const res = await apiClient<{
        success: boolean;
        purchaseOrder: SalonPurchaseOrder;
        whatsappDispatched?: boolean;
        supplierPhone?: string;
        error?: string;
      }>(
        `/api/salon/inventory/purchase-orders/${order._id}/send-whatsapp`,
        { method: 'POST', body: JSON.stringify({}) }
      );
      if (!res?.success) throw new Error(res?.error || 'Failed to dispatch PO PDF');
      notify(
        res.whatsappDispatched
          ? `Sent ${res.purchaseOrder.poNumber} PDF on WhatsApp`
          : res.supplierPhone
            ? `PO PDF generated (${res.purchaseOrder.poNumber}); WhatsApp queued for ${res.supplierPhone}`
            : `PO PDF generated — add supplier phone to send via WhatsApp`
      );
      await refreshAll(true);
      broadcastInventoryMutation();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Unable to send PO on WhatsApp', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDownloadPoPdf = async (order: SalonPurchaseOrder) => {
    try {
      const token = await getAuthToken();
      const tenantId = getStoredTenantId();
      const branchId = typeof window !== 'undefined' ? localStorage.getItem('tharo_active_branch_id') : '';
      const res = await fetch(`/api/salon/inventory/purchase-orders/${order._id}/pdf`, {
        credentials: 'include',
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(tenantId ? { 'x-tenant-id': tenantId } : {}),
          ...(branchId ? { 'x-branch-id': branchId } : {}),
          'x-active-vertical': 'salon',
        },
      });
      if (!res.ok) throw new Error('Unable to generate PO PDF');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${order.poNumber.toLowerCase().replace(/[^a-z0-9_-]/g, '_')}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Unable to download PO PDF', 'error');
    }
  };

  const handleReceiveGrn = async (orderId: string, payload: GrnReceivePayload) => {
    setIsSubmitting(true);
    try {
      const res = await apiClient<{
        success: boolean;
        purchaseOrder: SalonPurchaseOrder;
        whatsappDispatched?: boolean;
        error?: string;
      }>(
        `/api/salon/inventory/purchase-orders/${orderId}/receive`,
        { method: 'POST', body: JSON.stringify(payload) }
      );
      if (!res?.success) throw new Error(res?.error || 'Failed to post GRN');
      notify(
        res.whatsappDispatched
          ? `Completed ${res.purchaseOrder.poNumber} — stock updated & receipt sent on WhatsApp`
          : `GRN posted for ${res.purchaseOrder.poNumber} — stock and WAC updated`
      );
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
        if (drawer?.kind === 'supplier_inspect' && drawer.supplierId === supplier._id) {
          setDrawer(null);
        }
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
      setAuditDraftId(null);
      setAuditDraftEntries([]);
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
        setAuditDraftId(null);
        setAuditDraftEntries([]);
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
      const commBasis = (settings || DEFAULT_INVENTORY_SETTINGS).commissionBasis;
      exportRowsToCsv(
        `salon-inventory-catalog-${stamp}.csv`,
        [
          'Name',
          'Brand',
          'SKU',
          'Barcode',
          'Channel',
          'Category',
          'Unit Summary',
          'Pcs/Batch',
          'Active Batches',
          'On Hand',
          'Reorder Point',
          'Par Level',
          'Cost/pc',
          'All-Batch Value',
          'MRP',
          'Selling Price',
          'Net Margin %',
          'GST %',
          'HSN',
          'Comm %',
          '30d Daily Burn',
          'ABC Class',
          'Supplier',
          'Expiry',
        ],
        filteredProducts.map((p) => {
          const econ = p.economics || computeProductEconomics(p, commBasis);
          return [
            p.name,
            p.brand || '',
            p.sku,
            p.barcode || '',
            p.category === 'Retail' ? 'Retail' : 'Backbar',
            p.subCategory || '',
            formatProductUnitSummary(p),
            p.defaultPiecesPerBatch ?? 1,
            p.activeBatchCount ?? 1,
            p.stockLevel,
            p.lowStockThreshold,
            p.parLevel ?? '',
            p.costPrice,
            round2(p.totalBatchValue ?? p.stockLevel * p.costPrice),
            econ.mrp,
            econ.sellingPrice,
            p.category === 'Retail' ? econ.netMarginPct : '',
            p.gstRate ?? '',
            p.hsnCode || '',
            p.commissionRate ?? '',
            p.analytics?.avgDailyUsage30d ?? '',
            p.analytics?.abcClass ?? '',
            p.supplierName || '',
            p.expiryDate ? p.expiryDate.slice(0, 10) : '',
          ];
        })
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
    settings,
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
        hidden: drawer?.kind === 'product_create' || (!loading && products.length === 0),
        onClick: () => setDrawer({ kind: 'product_create' }),
      };
    }
    if (activeSubPage === 'orders') {
      if (ordersSection === 'suppliers') {
        return {
          label: 'Add Supplier',
          mobileLabel: 'Supplier',
          hidden: (drawer?.kind === 'supplier_form' && !drawer.supplier) || (!loading && suppliers.length === 0),
          onClick: () => setDrawer({ kind: 'supplier_form', supplier: null }),
        };
      }
      return {
        label: 'New PO',
        mobileLabel: 'PO',
        hidden: drawer?.kind === 'po_create' || (!loading && purchaseOrders.length === 0),
        onClick: () => setDrawer({ kind: 'po_create' }),
      };
    }
    if (activeSubPage === 'usage') {
      return {
        label: 'Log Usage',
        mobileLabel: 'Log',
        hidden:
          drawer?.kind === 'usage_log' ||
          (!loading && usageSection === 'ledger' && movements.length === 0),
        onClick: () => setDrawer({ kind: 'usage_log' }),
      };
    }
    return {
      label: 'Start Audit',
      mobileLabel: 'Audit',
      hidden: drawer?.kind === 'audit_start' || (!loading && audits.length === 0),
      onClick: () => setDrawer({ kind: 'audit_start' }),
    };
  }, [
    activeSubPage,
    ordersSection,
    usageSection,
    drawer,
    loading,
    products.length,
    suppliers.length,
    purchaseOrders.length,
    movements.length,
    audits.length,
  ]);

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
      ...(canTransferStock
        ? [
            {
              id: 'transfer',
              label: 'Transfer Stock',
              icon: <ArrowLeftRight className="w-3.5 h-3.5" />,
              isActive: drawer?.kind === 'stock_transfer',
              onClick: () => setDrawer({ kind: 'stock_transfer' }),
            },
          ]
        : []),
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
        id: 'settings',
        label: 'Accounting & Policy',
        icon: <Settings2 className="w-3.5 h-3.5" />,
        isActive: drawer?.kind === 'settings',
        onClick: () => setDrawer({ kind: 'settings' }),
      },
      {
        id: 'export',
        label: 'Export CSV',
        icon: <Download className="w-3.5 h-3.5" />,
        onClick: handleExportCsv,
      },
    ],
    [watchlistItems.length, watchlistOpen, isRefreshing, refreshAll, drawer?.kind, handleExportCsv, canTransferStock]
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
      : isAuditSheetOpen
      ? 'Search SKU, product, barcode'
      : 'Search audit code or scope';

  const inspectedProduct =
    drawer?.kind === 'product_inspect'
      ? products.find((p) => p._id === drawer.productId) || null
      : null;

  const inspectedOrder =
    drawer?.kind === 'po_inspect'
      ? purchaseOrders.find((po) => po._id === drawer.orderId) || null
      : null;

  const inspectedSupplier =
    drawer?.kind === 'supplier_inspect'
      ? suppliers.find((s) => s._id === drawer.supplierId) || null
      : null;

  const inspectedSupplierOrders = useMemo(() => {
    if (!inspectedSupplier) return { count: 0, totalSpend: 0 };
    const matched = purchaseOrders.filter(
      (po) =>
        po.supplierId === inspectedSupplier._id ||
        po.supplierName.toLowerCase() === inspectedSupplier.name.toLowerCase()
    );
    return {
      count: matched.length,
      totalSpend: round2(matched.reduce((s, po) => s + Number(po.totalAmount || 0), 0)),
    };
  }, [inspectedSupplier, purchaseOrders]);

  const inspectedMovement =
    drawer?.kind === 'movement_inspect'
      ? movements.find((m) => m._id === drawer.movementId) || null
      : null;

  const inspectedMovementProduct = useMemo(() => {
    if (!inspectedMovement) return null;
    return products.find((p) => p._id === inspectedMovement.productId) || null;
  }, [inspectedMovement, products]);

  const inspectedRecipe =
    drawer?.kind === 'recipe_inspect'
      ? recipes.find((r) => r._id === drawer.recipeId) || null
      : null;

  const inspectedAudit =
    drawer?.kind === 'audit_inspect' || drawer?.kind === 'audit_entry_inspect'
      ? audits.find((a) => a._id === drawer.auditId) || null
      : null;

  const inspectedAuditEntry = useMemo(() => {
    if (drawer?.kind !== 'audit_entry_inspect' || !inspectedAudit) return null;
    const pool =
      activeAudit && activeAudit._id === inspectedAudit._id
        ? effectiveAuditEntries
        : inspectedAudit.entries || [];
    return pool.find((e) => e.productId === drawer.productId) || null;
  }, [drawer, inspectedAudit, activeAudit, effectiveAuditEntries]);

  const inspectedAuditEntryProduct = useMemo(() => {
    if (!inspectedAuditEntry) return null;
    return products.find((p) => p._id === inspectedAuditEntry.productId) || null;
  }, [inspectedAuditEntry, products]);

  const isReadOnlyInspectDrawer =
    drawer?.kind === 'product_inspect' ||
    (drawer?.kind === 'po_inspect' && !drawer.receiveMode) ||
    drawer?.kind === 'supplier_inspect' ||
    drawer?.kind === 'movement_inspect' ||
    drawer?.kind === 'recipe_inspect' ||
    drawer?.kind === 'audit_inspect' ||
    drawer?.kind === 'audit_entry_inspect';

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
    <div className="flex flex-col lg:h-full min-h-0 gap-2.5">
      {/* ── 1. Collapsible Bento KPI Strip (4 Operational Cards) ─────────── */}
      <SalonKpiStrip visible={showKpiWidgets} columns={4}>
        <SalonKpiCard
          label="Reorder & Expiry Risk"
          value={<span className="tabular-nums">{riskCount}</span>}
          subtext={
            <span className="tabular-nums">
              {stats.outOfStockCount} out · {expiryRiskCount} exp{(stats.deadStockCount ?? 0) > 0 ? ` · ${stats.deadStockCount} dead` : ''}
            </span>
          }
          tone={riskCount > 0 || expiryRiskCount > 0 ? 'amber' : 'teal'}
          isActive={
            activeSubPage === 'catalog' &&
            (stockFilter === 'risk' || stockFilter === 'low' || stockFilter === 'out')
          }
          onClick={() => {
            setActiveSubPage('catalog');
            setStockFilter((prev) => (prev === 'risk' ? 'all' : 'risk'));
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
              Profit {formatInr(stats.potentialMargin)} · {stats.retailCount} SKUs
            </span>
          }
          tooltip={`Retail stock value ${formatInr(stats.totalRetailValue)} · Est. gross profit ${formatInr(stats.potentialMargin)} (${Math.round(stats.retailMarginPct || 0)}%) across ${stats.retailCount} SKUs`}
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
              {stats.supplyCount} SKUs · {formatInr(stats.cogs30dValue ?? stats.shrinkage30dValue)} COGS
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
        <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible min-w-0">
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
                    {(activeFiltersCount > 0 || (isAuditSheetOpen ? auditCountFilter.trim() !== '' : searchQuery.trim() !== '')) && (
                      <button
                        type="button"
                        onClick={handleResetFilters}
                        className="tahoe-touch-target relative text-[11px] font-medium text-[#0f766e] dark:text-teal-300 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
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
                <SalonAtlasFilterSection
                  layoutId="salon-inventory-atlas"
                  domainLabel="Category"
                  isVisible={activeSubPage === 'catalog' && viewMode === 'atlas'}
                  hasDateValues={true}
                />

                {/* #1 Date & Financial Year (strictly for Orders -> POs, Usage -> Ledger & Audit list) */}
                {((activeSubPage === 'orders' && ordersSection === 'purchase_orders') ||
                  (activeSubPage === 'usage' && usageSection === 'ledger') ||
                  (activeSubPage === 'audit' && !activeAudit)) && (
                  <SalonDateFilterSection
                    state={dateFilter}
                    onChange={(next) => {
                      setDateFilter(next);
                      setCurrentPage(1);
                    }}
                    isOpen={openFilterSections.date}
                    onToggle={() => setOpenFilterSections((s) => ({ ...s, date: !s.date }))}
                    getCountForWindow={(windowBounds) => {
                      if (activeSubPage === 'orders') {
                        return windowBounds === null
                          ? purchaseOrders.length
                          : purchaseOrders.filter((po) => matchesSalonDateWindow(po.createdAt, windowBounds)).length;
                      }
                      if (activeSubPage === 'usage') {
                        return windowBounds === null
                          ? movements.length
                          : movements.filter((m) => matchesSalonDateWindow(m.createdAt, windowBounds)).length;
                      }
                      return windowBounds === null
                        ? audits.length
                        : audits.filter((a) => matchesSalonDateWindow(a.createdAt, windowBounds)).length;
                    }}
                    ariaLabelPrefix={
                      activeSubPage === 'orders'
                        ? 'purchase order'
                        : activeSubPage === 'usage'
                        ? 'stock movement'
                        : 'stock audit'
                    }
                  />
                )}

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
                  {renderFilterOption('Reorder & Exp Risk', stockFilter === 'risk', () => setStockFilter('risk'), riskCount)}
                  {renderFilterOption('In Stock', stockFilter === 'healthy', () => setStockFilter('healthy'))}
                  {renderFilterOption('Low Stock', stockFilter === 'low', () => setStockFilter('low'), stats.lowStockCount)}
                  {renderFilterOption('Out of Stock', stockFilter === 'out', () => setStockFilter('out'), stats.outOfStockCount)}
                  {renderFilterOption('Expiring <= 30d', stockFilter === 'expiring_soon', () => setStockFilter('expiring_soon'), stats.expiringSoonCount)}
                  {renderFilterOption('Expired', stockFilter === 'expired', () => setStockFilter('expired'), stats.expiredCount)}
                  {renderFilterOption('Dead Stock (60d+)', stockFilter === 'dead_stock', () => setStockFilter('dead_stock'), stats.deadStockCount ?? 0)}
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
                      products.filter((p) => ((p.subCategory || '').trim() || 'General') === cat).length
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

                <SalonFilterSortSection
                  isOpen={openFilterSections.sort}
                  onToggle={() => setOpenFilterSections((s) => ({ ...s, sort: !s.sort }))}
                  activeValue={catalogSort.field}
                  activeDirection={catalogSort.direction}
                  defaultValue="name"
                  onSelect={(field) =>
                    setCatalogSort((prev) =>
                      toggleSalonSortState(
                        prev,
                        field,
                        field === 'value' || field === 'price' ? 'desc' : 'asc'
                      )
                    )
                  }
                  options={[
                    { value: 'name', label: 'Product Name' },
                    { value: 'channel', label: 'Channel' },
                    { value: 'sku', label: 'SKU / Unit' },
                    { value: 'stock', label: 'Stock Level' },
                    { value: 'price', label: 'Price / Cost' },
                    { value: 'value', label: 'Stock Value' },
                    { value: 'expiry', label: 'Expiry Date' },
                  ]}
                />
              </>
            )}

            {activeSubPage === 'orders' && (
              <>
                {ordersSection === 'purchase_orders' && (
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
                        ['ordered', 'Sent'],
                        ['partially_received', 'Partial GRN'],
                        ['received', 'Completed'],
                        ['cancelled', 'Cancelled'],
                      ] as Array<['all' | SalonPurchaseOrderStatus, string]>
                    ).map(([val, lbl]) => renderFilterOption(lbl, poStatusFilter === val, () => setPoStatusFilter(val)))}
                  </SalonFilterDisclosureSection>
                )}

                {ordersSection === 'purchase_orders' ? (
                  <SalonFilterSortSection
                    isOpen={openFilterSections.sort}
                    onToggle={() => setOpenFilterSections((s) => ({ ...s, sort: !s.sort }))}
                    activeValue={orderSort.field}
                    activeDirection={orderSort.direction}
                    defaultValue="po"
                    onSelect={(field) =>
                      setOrderSort((prev) =>
                        toggleSalonSortState(prev, field, field === 'total' || field === 'po' ? 'desc' : 'asc')
                      )
                    }
                    options={[
                      { value: 'po', label: 'PO & Supplier' },
                      { value: 'eta', label: 'Expected Delivery' },
                      { value: 'status', label: 'Status' },
                      { value: 'total', label: 'Total Amount' },
                    ]}
                  />
                ) : (
                  <SalonFilterSortSection
                    isOpen={openFilterSections.sort}
                    onToggle={() => setOpenFilterSections((s) => ({ ...s, sort: !s.sort }))}
                    activeValue={supplierSort.field}
                    activeDirection={supplierSort.direction}
                    defaultValue="name"
                    onSelect={(field) => setSupplierSort((prev) => toggleSalonSortState(prev, field, 'asc'))}
                    options={[
                      { value: 'name', label: 'Supplier Name' },
                      { value: 'leadTime', label: 'Lead Time' },
                    ]}
                  />
                )}
              </>
            )}

            {activeSubPage === 'usage' && (
              <>
                {usageSection === 'ledger' && (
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
                      ['transfer_out', 'Transfer Out'],
                      ['transfer_in', 'Transfer In'],
                      ['manual_add', 'Manual Add'],
                      ['manual_deduct', 'Manual Deduct'],
                    ].map(([val, lbl]) =>
                      renderFilterOption(lbl, movementTypeFilter === val, () => setMovementTypeFilter(val))
                    )}
                  </SalonFilterDisclosureSection>
                )}

                {usageSection === 'ledger' ? (
                  <SalonFilterSortSection
                    isOpen={openFilterSections.sort}
                    onToggle={() => setOpenFilterSections((s) => ({ ...s, sort: !s.sort }))}
                    activeValue={movementSort.field}
                    activeDirection={movementSort.direction}
                    defaultValue="date"
                    onSelect={(field) =>
                      setMovementSort((prev) =>
                        toggleSalonSortState(prev, field, field === 'date' || field === 'cost' ? 'desc' : 'asc')
                      )
                    }
                    options={[
                      { value: 'date', label: 'Timestamp' },
                      { value: 'product', label: 'Product' },
                      { value: 'type', label: 'Movement Type' },
                      { value: 'delta', label: 'Stock Change' },
                      { value: 'cost', label: 'Cost Impact' },
                    ]}
                  />
                ) : (
                  <SalonFilterSortSection
                    isOpen={openFilterSections.sort}
                    onToggle={() => setOpenFilterSections((s) => ({ ...s, sort: !s.sort }))}
                    activeValue={recipeSort.field}
                    activeDirection={recipeSort.direction}
                    defaultValue="name"
                    onSelect={(field) =>
                      setRecipeSort((prev) =>
                        toggleSalonSortState(prev, field, field === 'count' ? 'desc' : 'asc')
                      )
                    }
                    options={[
                      { value: 'name', label: 'Treatment Name' },
                      { value: 'category', label: 'Category' },
                      { value: 'count', label: 'Consumables Count' },
                    ]}
                  />
                )}
              </>
            )}

            {activeSubPage === 'audit' && (
              <>
                {!activeAudit ? (
                  <>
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

                    <SalonFilterSortSection
                      isOpen={openFilterSections.sort}
                      onToggle={() => setOpenFilterSections((s) => ({ ...s, sort: !s.sort }))}
                      activeValue={auditSort.field}
                      activeDirection={auditSort.direction}
                      defaultValue="date"
                      onSelect={(field) =>
                        setAuditSort((prev) =>
                          toggleSalonSortState(prev, field, field === 'date' ? 'desc' : 'asc')
                        )
                      }
                      options={[
                        { value: 'date', label: 'Timestamp' },
                        { value: 'code', label: 'Audit Code' },
                        { value: 'status', label: 'Status' },
                        { value: 'variance', label: 'Variance Impact' },
                      ]}
                    />
                  </>
                ) : (
                  <SalonFilterSortSection
                    isOpen={openFilterSections.sort}
                    onToggle={() => setOpenFilterSections((s) => ({ ...s, sort: !s.sort }))}
                    activeValue={auditEntrySort.field}
                    activeDirection={auditEntrySort.direction}
                    defaultValue="name"
                    onSelect={(field) =>
                      setAuditEntrySort((prev) =>
                        toggleSalonSortState(
                          prev,
                          field,
                          field === 'varianceQty' || field === 'varianceValue' ? 'desc' : 'asc'
                        )
                      )
                    }
                    options={[
                      { value: 'name', label: 'Product / SKU' },
                      { value: 'systemQty', label: 'System Qty' },
                      { value: 'countedQty', label: 'Counted Qty' },
                      { value: 'varianceQty', label: 'Variance Qty' },
                      { value: 'varianceValue', label: 'Variance Impact' },
                    ]}
                  />
                )}
              </>
            )}
              </div>
            </div>
          </SalonAdaptiveFilterDrawer>

          {/* Main Operations Column */}
          <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible lg:gap-3 @container">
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
                    value={isAuditSheetOpen ? auditCountFilter : searchQuery}
                    onChange={(val) =>
                      isAuditSheetOpen ? setAuditCountFilter(val) : setSearchQuery(val)
                    }
                    placeholder={searchPlaceholder}
                    compact={filterCtrl.isSearchCompact}
                    className="flex-1 min-w-0 max-w-[320px]"
                  />
                )}
                <SalonDrilldownFilterPill
                  label={activeDrilldownLabel}
                  onClear={handleResetFilters}
                />
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {activeListCount > 0 && (
                  <SalonListPagination
                    totalItems={activeListCount}
                    currentPage={safeInventoryPage}
                    pageSize={dynamicPageSize}
                    onPageChange={setCurrentPage}
                    isAtlasMode={activeSubPage === 'catalog' && viewMode === 'atlas'}
                    atlasClusterCount={catalogAtlasClusterCount}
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
                    compact={filterCtrl.isToolbarCompact || isRightInspectorOpen}
                    onClick={primaryAction.onClick}
                  />
                )}
              </div>
            </SalonToolbarBar>

          {/* Active Sub-Page Content (Unified Persistent Canvas Ref) */}
          <div ref={canvasRef} data-salon-scroll-canvas="true" className="lg:flex-1 lg:min-h-0 lg:flex lg:flex-col lg:overflow-y-clip lg:overflow-x-visible @container">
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
              sortState={catalogSort}
              onSortField={(field) =>
                setCatalogSort((prev) =>
                  toggleSalonSortState(prev, field, field === 'price' ? 'desc' : 'asc')
                )
              }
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
              onToggleSelectAllFiltered={() => {
                const allIds = filteredProducts.map((p) => p._id);
                const allSelected = allIds.length > 0 && allIds.every((id) => selectedProductIds.includes(id));
                setSelectedProductIds(allSelected ? [] : allIds);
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
              onAtlasFocusGroup={(groupKey) => {
                const parts = groupKey.split(' · ');
                const channelPart = parts[0];
                const subPart = parts.slice(1).join(' · ').trim();
                if (channelPart === 'Retail') {
                  setChannelFilter('Retail');
                } else if (channelPart === 'Backbar') {
                  setChannelFilter('Professional_Supply');
                }
                setCategoryFilter(subPart || 'all');
                setCurrentPage(1);
                setViewMode('grid');
              }}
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
              totalOrdersCount={purchaseOrders.length}
              paginatedOrders={paginatedOrders}
              suppliers={filteredSuppliers}
              totalSuppliersCount={suppliers.length}
              paginatedSuppliers={paginatedSuppliers}
              activeOrderId={drawer?.kind === 'po_inspect' ? drawer.orderId : null}
              activeSupplierId={drawer?.kind === 'supplier_inspect' ? drawer.supplierId : null}
              orderSort={orderSort}
              onSortOrder={(field) =>
                setOrderSort((prev) =>
                  toggleSalonSortState(prev, field, field === 'total' || field === 'po' ? 'desc' : 'asc')
                )
              }
              supplierSort={supplierSort}
              onSortSupplier={(field) =>
                setSupplierSort((prev) => toggleSalonSortState(prev, field, 'asc'))
              }
              onInspectOrder={(po) =>
                setDrawer((prev) =>
                  prev?.kind === 'po_inspect' && prev.orderId === po._id && !prev.receiveMode
                    ? null
                    : { kind: 'po_inspect', orderId: po._id, receiveMode: false }
                )
              }
              onEditOrder={(po) => setDrawer({ kind: 'po_edit', order: po })}
              onReceiveOrder={(po) => setDrawer({ kind: 'po_inspect', orderId: po._id, receiveMode: true })}
              onCreateOrder={(sup) => setDrawer({ kind: 'po_create', supplierId: sup?._id })}
              onInspectSupplier={(sup) =>
                setDrawer((prev) =>
                  prev?.kind === 'supplier_inspect' && prev.supplierId === sup._id
                    ? null
                    : { kind: 'supplier_inspect', supplierId: sup._id }
                )
              }
              onCreateSupplier={() => setDrawer({ kind: 'supplier_form', supplier: null })}
              onEditSupplier={(sup) => setDrawer({ kind: 'supplier_form', supplier: sup })}
              onDeleteSupplier={(sup, el) => requestDeleteSupplier(sup, el)}
              onResetFilters={handleResetFilters}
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
              totalMovementsCount={movements.length}
              paginatedMovements={paginatedMovements}
              recipes={filteredRecipes}
              totalRecipesCount={recipes.length}
              paginatedRecipes={paginatedRecipes}
              movementSort={movementSort}
              onSortMovement={(field) =>
                setMovementSort((prev) =>
                  toggleSalonSortState(prev, field, field === 'date' || field === 'cost' ? 'desc' : 'asc')
                )
              }
              recipeSort={recipeSort}
              onSortRecipe={(field) =>
                setRecipeSort((prev) =>
                  toggleSalonSortState(prev, field, field === 'count' ? 'desc' : 'asc')
                )
              }
              activeMovementId={drawer?.kind === 'movement_inspect' ? drawer.movementId : null}
              activeRecipeId={drawer?.kind === 'recipe_inspect' ? drawer.recipeId : null}
              onInspectMovement={(m) =>
                setDrawer((prev) =>
                  prev?.kind === 'movement_inspect' && prev.movementId === m._id
                    ? null
                    : { kind: 'movement_inspect', movementId: m._id }
                )
              }
              onLogUsage={() => setDrawer({ kind: 'usage_log' })}
              onInspectRecipe={(rec) =>
                setDrawer((prev) =>
                  prev?.kind === 'recipe_inspect' && prev.recipeId === rec._id
                    ? null
                    : { kind: 'recipe_inspect', recipeId: rec._id }
                )
              }
              onEditRecipe={(rec) => setDrawer({ kind: 'recipe_edit', recipe: rec })}
              onResetFilters={handleResetFilters}
            />
          )}

          {activeSubPage === 'audit' && (
            <InventoryAuditView
              audits={filteredAudits}
              totalAuditsCount={audits.length}
              paginatedAudits={paginatedAudits}
              activeAudit={activeAudit}
              activeInspectAuditId={drawer?.kind === 'audit_inspect' ? drawer.auditId : null}
              activeInspectEntryProductId={
                drawer?.kind === 'audit_entry_inspect' ? drawer.productId : null
              }
              effectiveAuditEntries={effectiveAuditEntries}
              paginatedAuditEntries={paginatedAuditEntries}
              productBarcodeMap={productBarcodeMap}
              auditSort={auditSort}
              onSortAudit={(field) =>
                setAuditSort((prev) =>
                  toggleSalonSortState(prev, field, field === 'date' ? 'desc' : 'asc')
                )
              }
              auditEntrySort={auditEntrySort}
              onSortAuditEntry={(field) =>
                setAuditEntrySort((prev) =>
                  toggleSalonSortState(
                    prev,
                    field,
                    field === 'varianceQty' || field === 'varianceValue' ? 'desc' : 'asc'
                  )
                )
              }
              onUpdateAuditEntry={handleUpdateAuditEntry}
              savingAudit={isSubmitting}
              onOpenAudit={(a) => {
                setAuditCountFilter('');
                setAuditDraftId(null);
                setAuditDraftEntries([]);
                setCurrentPage(1);
                setActiveAuditId(a ? a._id : null);
                setDrawer(null);
              }}
              onInspectAudit={(a) =>
                setDrawer((prev) =>
                  prev?.kind === 'audit_inspect' && prev.auditId === a._id
                    ? null
                    : { kind: 'audit_inspect', auditId: a._id }
                )
              }
              onInspectAuditEntry={(a, entry) =>
                setDrawer((prev) =>
                  prev?.kind === 'audit_entry_inspect' &&
                  prev.auditId === a._id &&
                  prev.productId === entry.productId
                    ? null
                    : { kind: 'audit_entry_inspect', auditId: a._id, productId: entry.productId }
                )
              }
              onStartAudit={() => setDrawer({ kind: 'audit_start' })}
              onSaveAuditDraft={handleSaveAuditDraft}
              onFinalizeAudit={requestFinalizeAudit}
              onCancelAudit={requestCancelAudit}
              onResetFilters={handleResetFilters}
            />
          )}
          </div>

          {/* Single Floating Bulk Selection Bar (Catalog only) */}
          {activeSubPage === 'catalog' && selectedProductIds.length > 0 && (
            <div className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] lg:bottom-5 left-1/2 -translate-x-1/2 z-[110] lg:z-40 max-w-[calc(100vw-1.5rem)] salon-liquid-glass rounded-2xl px-3.5 py-2 flex items-center gap-2.5 shadow-lg mobile-keyboard-hide">
              <span className="text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                {selectedProductIds.length} selected
              </span>
              <div className="w-px h-4 bg-slate-300/80 dark:bg-white/15" />
              <button
                type="button"
                onClick={() => setDrawer({ kind: 'bulk_update' })}
                className="tahoe-touch-target min-h-[36px] lg:min-h-0 h-9 lg:h-7 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Bulk Update
              </button>
              <button
                type="button"
                onClick={(e) => requestBulkDelete(e.currentTarget)}
                className="tahoe-touch-target min-h-[36px] lg:min-h-0 h-9 lg:h-7 px-2.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 text-rose-600 dark:text-rose-300 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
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
          panelKey={
            drawer
              ? `${drawer.kind}-${
                  'productId' in drawer && 'auditId' in drawer
                    ? `${drawer.auditId}-${drawer.productId}`
                    : 'productId' in drawer
                    ? drawer.productId
                    : 'orderId' in drawer
                    ? drawer.orderId
                    : 'supplierId' in drawer
                    ? drawer.supplierId
                    : 'movementId' in drawer
                    ? drawer.movementId
                    : 'recipeId' in drawer
                    ? drawer.recipeId
                    : 'auditId' in drawer
                    ? drawer.auditId
                    : 'active'
                }`
              : null
          }
          onClose={() => setDrawer(null)}
          surface={
            isReadOnlyInspectDrawer || drawer?.kind === 'stock_transfer'
              ? 'slate'
              : 'glass'
          }
          size="standard"
          ariaLabel="Inventory Inspector"
        >
          {drawer?.kind === 'product_inspect' && inspectedProduct && (
            <ProductInspectorDrawer
              product={inspectedProduct}
              movements={inspectedMovements}
              movementsLoading={inspectedMovementsLoading}
              batches={inspectedBatches}
              batchesLoading={inspectedBatchesLoading}
              statistics={inspectedStats || inspectedProduct.analytics}
              economics={inspectedEconomics || inspectedProduct.economics}
              settings={settings || DEFAULT_INVENTORY_SETTINGS}
              onOrderQty={stats.onOrderUnitsMap?.[inspectedProduct._id] || 0}
              isSubmitting={isSubmitting}
              onClose={() => setDrawer(null)}
              onEdit={(p) => setDrawer({ kind: 'product_edit', product: p })}
              onAdjustStock={(p) => setDrawer({ kind: 'stock_adjust', product: p })}
              onCreatePo={(p) =>
                setDrawer({ kind: 'po_create', supplierId: p.supplierId, products: [p] })
              }
              onSellInPos={onNavigateToPOS}
              onAddBatch={handleAddBatch}
              onToggleBatchStatus={handleToggleBatchStatus}
              onDelete={requestDeleteProduct}
            />
          )}

          {(drawer?.kind === 'product_create' || drawer?.kind === 'product_edit') && (
            <ProductFormDrawer
              mode={drawer.kind === 'product_create' ? 'create' : 'edit'}
              initialProduct={drawer.kind === 'product_edit' ? drawer.product : null}
              categories={categories}
              suppliers={suppliers}
              settings={settings || DEFAULT_INVENTORY_SETTINGS}
              isSubmitting={isSubmitting}
              onClose={() => setDrawer(null)}
              onSubmit={handleSaveProduct}
            />
          )}

          {drawer?.kind === 'stock_adjust' && (
            <StockAdjustDrawer
              product={drawer.product}
              settings={settings || DEFAULT_INVENTORY_SETTINGS}
              isSubmitting={isSubmitting}
              onClose={() => setDrawer(null)}
              onSubmit={(payload) => handleAdjustStock(drawer.product, payload)}
            />
          )}

          {drawer?.kind === 'po_create' && (
            <PurchaseOrderFormDrawer
              products={products}
              suppliers={suppliers}
              settings={settings || DEFAULT_INVENTORY_SETTINGS}
              onOrderMap={stats.onOrderUnitsMap || {}}
              initialSupplierId={drawer.supplierId}
              initialProducts={drawer.products}
              isSubmitting={isSubmitting}
              onClose={() => setDrawer(null)}
              onSubmit={handleCreatePo}
            />
          )}

          {drawer?.kind === 'po_edit' && (
            <PurchaseOrderFormDrawer
              products={products}
              suppliers={suppliers}
              settings={settings || DEFAULT_INVENTORY_SETTINGS}
              onOrderMap={stats.onOrderUnitsMap || {}}
              initialOrder={drawer.order}
              isSubmitting={isSubmitting}
              onClose={() => setDrawer({ kind: 'po_inspect', orderId: drawer.order._id })}
              onSubmit={(payload) => handleUpdatePo(drawer.order._id, payload)}
            />
          )}

          {drawer?.kind === 'po_inspect' && inspectedOrder && (
            <PurchaseOrderInspectorDrawer
              order={inspectedOrder}
              products={products}
              settings={settings || DEFAULT_INVENTORY_SETTINGS}
              initialReceiveMode={drawer.receiveMode}
              isSubmitting={isSubmitting}
              onClose={() => setDrawer(null)}
              onEditOrder={(po) => setDrawer({ kind: 'po_edit', order: po })}
              onUpdateStatus={handleUpdatePoStatus}
              onSendWhatsapp={handleSendPoWhatsapp}
              onDownloadPdf={handleDownloadPoPdf}
              onRequestCancelOrder={requestCancelOrder}
              onRequestDeleteOrder={requestDeleteOrder}
              onReceiveGrn={handleReceiveGrn}
            />
          )}

          {drawer?.kind === 'supplier_inspect' && inspectedSupplier && (
            <SupplierInspectorDrawer
              supplier={inspectedSupplier}
              ordersCount={inspectedSupplierOrders.count}
              totalOrderSpend={inspectedSupplierOrders.totalSpend}
              onClose={() => setDrawer(null)}
              onCreatePo={(sup) => setDrawer({ kind: 'po_create', supplierId: sup._id })}
              onEdit={(sup) => setDrawer({ kind: 'supplier_form', supplier: sup })}
              onDelete={(sup, el) => requestDeleteSupplier(sup, el)}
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

          {drawer?.kind === 'movement_inspect' && inspectedMovement && (
            <MovementInspectorDrawer
              movement={inspectedMovement}
              product={inspectedMovementProduct}
              onClose={() => setDrawer(null)}
              onInspectProduct={(p) => {
                setActiveSubPage('catalog');
                setDrawer({ kind: 'product_inspect', productId: p._id });
              }}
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

          {drawer?.kind === 'recipe_inspect' && inspectedRecipe && (
            <ServiceRecipeInspectorDrawer
              recipe={inspectedRecipe}
              products={products}
              onClose={() => setDrawer(null)}
              onEditRecipe={(rec) => setDrawer({ kind: 'recipe_edit', recipe: rec })}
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

          {drawer?.kind === 'audit_inspect' && inspectedAudit && (
            <AuditSessionInspectorDrawer
              audit={inspectedAudit}
              onClose={() => setDrawer(null)}
              onOpenCountSheet={(a) => {
                setAuditCountFilter('');
                setAuditDraftId(null);
                setAuditDraftEntries([]);
                setCurrentPage(1);
                setActiveAuditId(a._id);
                setDrawer(null);
              }}
            />
          )}

          {drawer?.kind === 'audit_entry_inspect' && inspectedAudit && inspectedAuditEntry && (
            <AuditEntryInspectorDrawer
              audit={inspectedAudit}
              entry={inspectedAuditEntry}
              product={inspectedAuditEntryProduct}
              onClose={() => setDrawer(null)}
              onInspectProduct={(p) => {
                setActiveAuditId(null);
                setActiveSubPage('catalog');
                setDrawer({ kind: 'product_inspect', productId: p._id });
              }}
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

          {drawer?.kind === 'settings' && (
            <InventorySettingsDrawer
              settings={settings || DEFAULT_INVENTORY_SETTINGS}
              isSubmitting={isSubmitting}
              onClose={() => setDrawer(null)}
              onSubmit={handleSaveInventorySettings}
            />
          )}

          {drawer?.kind === 'stock_transfer' && (
            <StockTransferDrawer
              products={products}
              branches={branches.map((b) => ({
                id: b.id || b.branchId || '',
                name: b.name,
                city: b.city,
              }))}
              currentBranchId={selectedBranchId}
              initialProduct={drawer.initialProduct}
              isSubmitting={isSubmitting}
              onClose={() => setDrawer(null)}
              onSubmit={handleTransferStock}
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
                    <span className={stockMeta.badgeCls}>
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
        anchorRect={confirmState?.anchorRect || null}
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
