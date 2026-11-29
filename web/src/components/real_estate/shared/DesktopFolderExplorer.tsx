'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MotionConfig } from 'framer-motion';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Briefcase,
  Building2,
  Calculator,
  ChevronLeft,
  ChevronRight,
  Clock,
  Columns,
  Compass,
  Edit3,
  Eye,
  EyeOff,
  FileCheck,
  FileText,
  Folder,
  FolderInput,
  FolderPlus,
  Home,
  Layers,
  LayoutGrid,
  List,
  ListChecks,
  Lock,
  PanelRight,
  Plus,
  RefreshCw,
  Search,
  Share2,
  Sparkles,
  Sprout,
  Trash2,
  Unlock,
  X
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import {
  DeveloperStaffMember,
  DirectoryCategory,
  DirectoryScope,
  PublicShareDefaults,
  RealEstateDeal,
  RealEstateDirectory,
  RealEstateLead,
  RealEstateMandate,
  RealEstateProject,
  RealEstateProperty,
  RealEstateSettings,
  RealEstateUnit
} from '@/types/realEstate';
import {
  BrokerBookVisitFormPanel,
  BrokerBulkUnitsFormPanel,
  BrokerCreateDealFormPanel,
  BrokerFolderFormPanel,
  BrokerHoldStatusFormPanel,
  BrokerItemFormPanel,
  BrokerMandateFormPanel,
  BrokerMoveItemsPanel,
} from '../broker/BrokerExplorerPagedPanels';
import {
  BrokerAdaptiveFilterDrawer,
  BrokerFiltersToggleButton,
  BrokerSegmentedControl,
  BrokerToolbarBar,
  BrokerToolbarOverflowMenu,
  BrokerToolbarPrimaryButton,
  BrokerToolbarSearch,
  useBrokerFilterController,
} from '../broker/BrokerFilterPrimitives';
import { BrokerPropertiesFilterPanel } from '../broker/BrokerPropertiesFilterPanel';
import {
  BrokerKpiCard,
  BrokerKpiStrip,
  BrokerSplitInspector,
} from '../broker/BrokerTahoePrimitives';
import {
  BrokerPropertiesIntelligenceWorkspace,
  type BrokerPropertiesMode,
} from '../broker/BrokerPropertiesIntelligenceWorkspace';
import { DirectoryShareModal } from './DirectoryShareModal';
import { DirectoryBreakdown, ExplorerInspectorPane } from './ExplorerInspectorPane';
import { ReSelect } from './ReSelect';
import {
  FeasibilityModal,
  FolderFormModal,
  ItemFormModal,
  MoveItemsModal,
  ProjectFormModal,
  UnitCostSheetModal,
  UnitHoldStatusModal
} from './ExplorerModals';
import {
  RE_BTN_PRIMARY,
  RE_BTN_SECONDARY,
  ReConfirmDialog,
  ReEmptyState,
  ReToastBanner,
  useReToast
} from './RealEstatePrimitives';
import { formatCompactMoney } from './realEstateUtils';

interface DesktopFolderExplorerProps {
  scope: DirectoryScope;
  initialFlatMode?: boolean;
  showKpiWidgets?: boolean;
  onOpenWhatsAppParser?: () => void;
  onOpenBrochure?: (property: RealEstateProperty) => void;
  onDealCreated?: () => void;
  onOpenDeals?: () => void;
}

type LayoutMode = 'icons' | 'list' | 'stacking';
type ListSortKey = 'default' | 'name' | 'price' | 'status';
type CategoryFilter = 'all' | DirectoryCategory;
type StatusFilter = 'all' | 'available' | 'held' | 'in_deal' | 'booked' | 'sold';
type SourceSegment = 'all' | 'mandate' | 'primary' | 'resale' | 'co_broking' | 'rental';
type ConfigFilter = 'all' | '1_2bhk' | '3bhk' | '4bhk_plus' | 'commercial' | 'plot';
type BudgetFilter = 'all' | 'under_1_5cr' | '1_5_3_5cr' | '3_5_6cr' | 'above_6cr' | 'rental';

interface DirectoryTreeResponse {
  success: boolean;
  scope: DirectoryScope;
  directories: RealEstateDirectory[];
  projects: RealEstateProject[];
  mandates?: RealEstateMandate[];
  units?: RealEstateUnit[];
  properties?: RealEstateProperty[];
  deals?: RealEstateDeal[];
  publicShareDefaults?: PublicShareDefaults;
}

const FALLBACK_PROPERTY_IMG =
  'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=800&q=80';

function normalizeCategory(raw?: string | null): DirectoryCategory {
  if (raw === 'Corporate' || raw === 'Commercial') return 'Corporate';
  if (raw === 'Agricultural') return 'Agricultural';
  return 'Residential';
}

function getCategoryLabel(category: DirectoryCategory): string {
  if (category === 'Corporate') return 'Corporate';
  if (category === 'Agricultural') return 'Agricultural';
  return 'Residential';
}

function getFolderKindLabel(dir: RealEstateDirectory): string {
  if (dir.kind === 'project_root') return `${getCategoryLabel(dir.category)} Project`;
  if (dir.kind === 'tower') return dir.category === 'Agricultural' ? 'Zone / Sector' : 'Tower / Wing';
  if (dir.kind === 'collection') return 'Shared Shortlist';
  return `${getCategoryLabel(dir.category)} Folder`;
}

function renderCategoryIcon(category: DirectoryCategory, kind?: RealEstateDirectory['kind'], className = 'w-6 h-6') {
  if (kind === 'collection') return <Share2 className={className} />;
  if (category === 'Corporate') return <Briefcase className={className} />;
  if (category === 'Agricultural') return <Sprout className={className} />;
  if (kind === 'project_root' || kind === 'tower') return <Building2 className={className} />;
  return <Folder className={className} />;
}

function getCategoryAccentBg(category: DirectoryCategory): string {
  if (category === 'Corporate') {
    return 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/20';
  }
  if (category === 'Agricultural') {
    return 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20';
  }
  return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20';
}

function getStatusAccentClass(status: string): string {
  if (status === 'Available' || status === 'Active') {
    return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20';
  }
  if (status === 'Held' || status === 'Under Offer') {
    return 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25';
  }
  if (status === 'Reserved') {
    return 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25';
  }
  if (status === 'Booked') {
    return 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border-indigo-500/25';
  }
  if (status === 'Sold' || status === 'Rented') {
    return 'bg-slate-500/12 text-slate-700 dark:text-zinc-300 border-slate-400/30';
  }
  return 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20';
}

function getStackingCardSurfaceClass(status: string, hasActiveDeal: boolean, isSelected: boolean): string {
  if (isSelected) {
    return 'ring-2 ring-emerald-500 border-emerald-500 bg-emerald-500/10';
  }
  if (status === 'Booked') {
    return 'border-indigo-500/35 bg-indigo-500/[0.06] hover:border-indigo-500/60';
  }
  if (status === 'Sold') {
    return 'border-slate-300 dark:border-white/15 bg-slate-100/80 dark:bg-zinc-900/60 hover:border-slate-400 dark:hover:border-white/25 opacity-90';
  }
  if (status === 'Held' || status === 'Reserved') {
    return 'border-amber-500/40 bg-amber-500/[0.07] hover:border-amber-500/65';
  }
  if (hasActiveDeal) {
    return 'border-sky-500/40 bg-sky-500/[0.06] hover:border-sky-500/65';
  }
  return 'border-emerald-500/25 bg-white dark:bg-zinc-900 hover:border-emerald-500/50';
}

function formatAreaMetric(
  carpetSqFt?: number,
  areaUnit?: string,
  landAreaValue?: number
): string {
  if (areaUnit && areaUnit !== 'Sq.Ft') {
    return `${(landAreaValue ?? carpetSqFt ?? 0).toLocaleString()} ${areaUnit}`;
  }
  return `${(carpetSqFt ?? 0).toLocaleString()} Sq.Ft`;
}

function convertAreaToSqFt(areaUnit?: string, landAreaValue?: number): number {
  const val = landAreaValue ?? 0;
  if (val <= 0) return 0;
  switch (areaUnit) {
    case 'Sq.Yd':
      return Math.round(val * 9);
    case 'Sq.Mtr':
      return Math.round(val * 10.7639);
    case 'Guntha':
      return Math.round(val * 1089);
    case 'Acre':
      return Math.round(val * 43560);
    case 'Hectare':
      return Math.round(val * 107639);
    default:
      return val;
  }
}

function getUnitSqFt(u: RealEstateUnit): number {
  if (u.carpetAreaSqFt && u.carpetAreaSqFt > 0) return u.carpetAreaSqFt;
  if (u.superBuiltUpSqFt && u.superBuiltUpSqFt > 0) return u.superBuiltUpSqFt;
  return convertAreaToSqFt(u.areaUnit, u.landAreaValue);
}

function getPropertySqFt(p: RealEstateProperty): number {
  if (p.carpetAreaSqFt && p.carpetAreaSqFt > 0) return p.carpetAreaSqFt;
  if (p.builtUpAreaSqFt && p.builtUpAreaSqFt > 0) return p.builtUpAreaSqFt;
  if (p.plotAreaSqFt && p.plotAreaSqFt > 0) return p.plotAreaSqFt;
  return convertAreaToSqFt(p.areaUnit, p.landAreaValue);
}

export const DesktopFolderExplorer: React.FC<DesktopFolderExplorerProps> = ({
  scope,
  initialFlatMode = false,
  showKpiWidgets = true,
  onOpenWhatsAppParser,
  onOpenBrochure,
  onDealCreated,
  onOpenDeals
}) => {
  const { toast, showToast, clearToast } = useReToast();

  // Remote state
  const [directories, setDirectories] = useState<RealEstateDirectory[]>([]);
  const [projects, setProjects] = useState<RealEstateProject[]>([]);
  const [mandates, setMandates] = useState<RealEstateMandate[]>([]);
  const [units, setUnits] = useState<RealEstateUnit[]>([]);
  const [properties, setProperties] = useState<RealEstateProperty[]>([]);
  const [deals, setDeals] = useState<RealEstateDeal[]>([]);
  const [leads, setLeads] = useState<RealEstateLead[]>([]);
  const [staffList, setStaffList] = useState<DeveloperStaffMember[]>([]);
  const [reSettings, setReSettings] = useState<RealEstateSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Navigation & View state
  const [navHistory, setNavHistory] = useState<{ items: (string | null)[]; idx: number }>({
    items: [null],
    idx: 0
  });
  const currentFolderId = navHistory.items[navHistory.idx] ?? null;
  const canGoBack = navHistory.idx > 0;
  const canGoForward = navHistory.idx < navHistory.items.length - 1;
  const [flatMode, setFlatMode] = useState(Boolean(initialFlatMode));
  const [brokerExtraMode, setBrokerExtraMode] = useState<
    'matchmaker' | 'cobroking' | 'import_queue' | null
  >(null);
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('icons');
  const [listSortKey, setListSortKey] = useState<ListSortKey>('default');
  const [listSortDir, setListSortDir] = useState<'asc' | 'desc'>('asc');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sourceSegment, setSourceSegment] = useState<SourceSegment>('all');
  const [configFilter, setConfigFilter] = useState<ConfigFilter>('all');
  const [budgetFilter, setBudgetFilter] = useState<BudgetFilter>('all');
  const [minSqFt, setMinSqFt] = useState('');
  const [maxSqFt, setMaxSqFt] = useState('');
  const [ocOnly, setOcOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [nowTs, setNowTs] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => setNowTs(Date.now()), 0);
    const interval = setInterval(() => setNowTs(Date.now()), 30000);
    return () => {
      clearTimeout(t);
      clearInterval(interval);
    };
  }, []);

  // Selection, Inspector, Masking & Context Menu
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [lastSelectedKey, setLastSelectedKey] = useState<string | null>(null);
  const [inspectorKey, setInspectorKey] = useState<string | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [unmaskedProperties, setUnmaskedProperties] = useState<Record<string, boolean>>({});
  const [draggingKeys, setDraggingKeys] = useState<string[]>([]);
  const [dropTargetFolderId, setDropTargetFolderId] = useState<string | null | undefined>(undefined);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; key: string } | null>(null);

  // Modal state
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState<RealEstateDirectory | null>(null);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<RealEstateProject | null>(null);
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingUnit, setEditingUnit] = useState<RealEstateUnit | null>(null);
  const [editingProperty, setEditingProperty] = useState<RealEstateProperty | null>(null);
  const [moveModalOpen, setMoveModalOpen] = useState(false);
  const [shareDirectory, setShareDirectory] = useState<RealEstateDirectory | null>(null);
  const [costSheetUnit, setCostSheetUnit] = useState<RealEstateUnit | null>(null);
  const [holdStatusUnit, setHoldStatusUnit] = useState<RealEstateUnit | null>(null);
  const [feasibilityOpen, setFeasibilityOpen] = useState(false);
  const [mandateModalOpen, setMandateModalOpen] = useState(false);
  const [bulkMandateTarget, setBulkMandateTarget] = useState<RealEstateMandate | null>(null);
  const [itemModalKind, setItemModalKind] = useState<'unit' | 'property'>(
    scope === 'developer' ? 'unit' : 'property'
  );
  const [bookVisitTarget, setBookVisitTarget] = useState<{
    targetTitle: string;
    buyerName?: string;
    buyerPhone?: string;
  } | null>(null);
  const [createDealTarget, setCreateDealTarget] = useState<{
    unit?: RealEstateUnit;
    property?: RealEstateProperty;
  } | null>(null);
  const [creatingShortlist, setCreatingShortlist] = useState(false);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    anchorEl?: HTMLElement | null;
    anchorRect?: DOMRect | null;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const explorerBodyRef = useRef<HTMLDivElement | null>(null);

  const fetchExplorerData = useCallback(async () => {
    try {
      setLoadError('');
      const [treeRes, settingsRes, leadsRes, staffRes] = await Promise.all([
        apiClient<DirectoryTreeResponse>(`/api/real-estate/directories?scope=${scope}`),
        apiClient<{ success: boolean; settings: RealEstateSettings }>('/api/real-estate/settings').catch(
          () => null
        ),
        scope === 'broker'
          ? apiClient<{ success: boolean; leads: RealEstateLead[] }>(
              '/api/real-estate/leads?vertical=broker_os&recordType=database&limit=100'
            ).catch(() => null)
          : Promise.resolve(null),
        scope === 'broker'
          ? apiClient<{ success: boolean; staff: DeveloperStaffMember[] }>(
              '/api/real-estate/leads/staff?vertical=broker_os'
            ).catch(() => null)
          : Promise.resolve(null)
      ]);
      if (treeRes?.success) {
        setDirectories(treeRes.directories || []);
        setProjects(treeRes.projects || []);
        setMandates(treeRes.mandates || []);
        setUnits(treeRes.units || []);
        setProperties(treeRes.properties || []);
        setDeals(treeRes.deals || []);
      }
      if (settingsRes?.success && settingsRes.settings) {
        setReSettings(settingsRes.settings);
      }
      if (leadsRes?.leads) {
        setLeads(leadsRes.leads);
      }
      if (staffRes?.staff) {
        setStaffList(staffRes.staff);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load workspace directories';
      setLoadError(msg);
      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [scope, showToast]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      setLoading(true);
      void fetchExplorerData();
    });
    return () => {
      active = false;
    };
  }, [fetchExplorerData]);

  useEffect(() => {
    const handleSync = () => {
      void fetchExplorerData();
    };
    window.addEventListener('tharo:broker_data_updated', handleSync);
    window.addEventListener('tharo:metadata_updated', handleSync);
    window.addEventListener('salon-data-updated', handleSync);
    return () => {
      window.removeEventListener('tharo:broker_data_updated', handleSync);
      window.removeEventListener('tharo:metadata_updated', handleSync);
      window.removeEventListener('salon-data-updated', handleSync);
    };
  }, [fetchExplorerData]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      if (initialFlatMode) {
        setFlatMode(true);
      }
    });
    return () => {
      active = false;
    };
  }, [initialFlatMode]);

  useEffect(() => {
    const dismissMenu = () => setContextMenu(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setContextMenu(null);
        setInspectorOpen(false);
        setSelectedKeys([]);
        setInspectorKey(null);
        return;
      }
      if (e.key === ' ' && inspectorKey) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        const isEditable =
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          (e.target as HTMLElement | null)?.isContentEditable;
        if (!isEditable) {
          e.preventDefault();
          setInspectorOpen((prev) => !prev);
        }
      }
    };
    window.addEventListener('click', dismissMenu);
    window.addEventListener('scroll', dismissMenu, true);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('click', dismissMenu);
      window.removeEventListener('scroll', dismissMenu, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [inspectorKey]);

  // O(1) lookup maps
  const dirMap = useMemo(() => {
    const map: Record<string, RealEstateDirectory> = {};
    for (const d of directories) map[d._id] = d;
    return map;
  }, [directories]);

  const projectMap = useMemo(() => {
    const map: Record<string, RealEstateProject> = {};
    for (const p of projects) {
      map[p._id] = p;
      if (p.projectCode) map[p.projectCode] = p;
    }
    return map;
  }, [projects]);

  const mandateByProjectId = useMemo(() => {
    const map: Record<string, RealEstateMandate> = {};
    for (const m of mandates) {
      map[m.projectId] = m;
      const matchedProj = projectMap[m.projectId];
      if (matchedProj?.projectCode) {
        map[matchedProj.projectCode] = m;
      }
    }
    return map;
  }, [mandates, projectMap]);

  const unitMap = useMemo(() => {
    const map: Record<string, RealEstateUnit> = {};
    for (const u of units) map[u._id] = u;
    return map;
  }, [units]);

  const propertyMap = useMemo(() => {
    const map: Record<string, RealEstateProperty> = {};
    for (const p of properties) map[p._id] = p;
    return map;
  }, [properties]);

  const { dealByUnitId, dealByUnitComposite, dealByTitle } = useMemo(() => {
    const byUnitId: Record<string, RealEstateDeal> = {};
    const byComposite: Record<string, RealEstateDeal> = {};
    const byTitle: Record<string, RealEstateDeal> = {};
    const rank = (d: RealEstateDeal) => (d.stage === 'Closed Lost' ? 0 : d.stage === 'Closed Won' ? 1 : 2);
    const assign = (map: Record<string, RealEstateDeal>, k: string, deal: RealEstateDeal) => {
      if (!k) return;
      const prev = map[k];
      if (!prev || rank(deal) > rank(prev)) map[k] = deal;
    };
    for (const deal of deals) {
      if (deal.unitId) assign(byUnitId, deal.unitId, deal);
      if (deal.projectId && deal.unitNumber) {
        assign(byComposite, `${deal.projectId}::${deal.unitNumber.toLowerCase()}`, deal);
      }
      if (deal.propertyOrUnitTitle) {
        assign(byTitle, deal.propertyOrUnitTitle.trim().toLowerCase(), deal);
      }
    }
    return { dealByUnitId: byUnitId, dealByUnitComposite: byComposite, dealByTitle: byTitle };
  }, [deals]);

  const getDealForUnit = useCallback(
    (unit: RealEstateUnit): RealEstateDeal | undefined =>
      dealByUnitId[unit._id] ||
      dealByUnitComposite[`${unit.projectId}::${unit.unitNumber.toLowerCase()}`] ||
      dealByTitle[`${unit.projectName} · Unit ${unit.unitNumber}`.toLowerCase()],
    [dealByUnitId, dealByUnitComposite, dealByTitle]
  );

  const getDealForProperty = useCallback(
    (prop: RealEstateProperty): RealEstateDeal | undefined =>
      dealByTitle[prop.title.trim().toLowerCase()],
    [dealByTitle]
  );

  const getHoldMinsLeft = useCallback(
    (unit: RealEstateUnit): number | null => {
      if (unit.status !== 'Held' || !unit.holdExpiresAt || nowTs <= 0) return null;
      return Math.max(0, Math.ceil((new Date(unit.holdExpiresAt).getTime() - nowTs) / 60000));
    },
    [nowTs]
  );

  const isActiveDeal = (deal?: RealEstateDeal): boolean =>
    Boolean(deal && deal.stage !== 'Closed Lost' && deal.stage !== 'Closed Won');

  const matchesStatusBucket = useCallback(
    (status: string, deal: RealEstateDeal | undefined, bucket: StatusFilter): boolean => {
      if (bucket === 'all') return true;
      if (bucket === 'available') return status === 'Available' || status === 'Active';
      if (bucket === 'held') return status === 'Held' || status === 'Reserved' || status === 'Under Offer';
      if (bucket === 'in_deal') return Boolean(deal && deal.stage !== 'Closed Lost' && deal.stage !== 'Closed Won');
      if (bucket === 'booked') {
        return status === 'Booked' || deal?.stage === 'Token Received' || deal?.stage === 'Agreement Executed';
      }
      if (bucket === 'sold') {
        return status === 'Sold' || status === 'Rented' || deal?.stage === 'Closed Won';
      }
      return true;
    },
    []
  );

  const matchesPropertySegment = useCallback(
    (prop: RealEstateProperty, segment: SourceSegment): boolean => {
      if (segment === 'all') return true;
      if (segment === 'mandate') return false;
      if (segment === 'primary') return prop.inventoryCategory === 'Primary Developer' || prop.listingType === 'Off-Plan';
      if (segment === 'resale') {
        return (
          prop.inventoryCategory === 'Resale Direct' ||
          (prop.listingType === 'Sale' &&
            prop.inventoryCategory !== 'Primary Developer' &&
            prop.inventoryCategory !== 'Co-Broking Network')
        );
      }
      if (segment === 'rental') return prop.inventoryCategory === 'Rental' || prop.listingType === 'Rent';
      if (segment === 'co_broking') {
        const coBroke = (prop as RealEstateProperty & { coBrokingDetails?: { isSharedOnNetwork?: boolean } }).coBrokingDetails?.isSharedOnNetwork;
        return prop.inventoryCategory === 'Co-Broking Network' || Boolean(coBroke);
      }
      return true;
    },
    []
  );

  // Restore folder + reopen edited listing modal after returning from Vastu Studio
  const handledReturnRef = useRef(false);
  useEffect(() => {
    if (handledReturnRef.current || loading || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const folderIdParam = params.get('folderId');
    const reopenUnitId = params.get('reopenUnitId');
    const reopenPropId = params.get('reopenPropId');
    const vastuSynced = params.get('vastuSynced');
    const vastuScore = params.get('vastuScore');

    if (!folderIdParam && !reopenUnitId && !reopenPropId && !vastuSynced) return;
    handledReturnRef.current = true;

    void Promise.resolve().then(() => {
      if (folderIdParam && dirMap[folderIdParam]) {
        setNavHistory({ items: [null, folderIdParam], idx: 1 });
        setFlatMode(false);
      }

      if (reopenUnitId && unitMap[reopenUnitId]) {
        const targetUnit = unitMap[reopenUnitId];
        setSelectedKeys([`unit:${targetUnit._id}`]);
        setInspectorKey(`unit:${targetUnit._id}`);
        setInspectorOpen(true);
        setEditingUnit(targetUnit);
        setEditingProperty(null);
        setItemModalKind('unit');
        setItemModalOpen(true);
      } else if (reopenPropId && propertyMap[reopenPropId]) {
        const targetProp = propertyMap[reopenPropId];
        setSelectedKeys([`prop:${targetProp._id}`]);
        setInspectorKey(`prop:${targetProp._id}`);
        setInspectorOpen(true);
        setEditingProperty(targetProp);
        setEditingUnit(null);
        setItemModalKind('property');
        setItemModalOpen(true);
      }

      if (vastuSynced === '1') {
        showToast(
          vastuScore
            ? `Vastu Floor Plan score (${vastuScore}/100) saved to listing`
            : 'Vastu Floor Plan score saved to listing'
        );
      }
    });

    params.delete('folderId');
    params.delete('reopenUnitId');
    params.delete('reopenPropId');
    params.delete('vastuSynced');
    params.delete('vastuScore');
    const nextSearch = params.toString();
    const cleanedUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`;
    window.history.replaceState({}, '', cleanedUrl);
  }, [loading, dirMap, unitMap, propertyMap, showToast]);

  const activeFolder = currentFolderId ? dirMap[currentFolderId] ?? null : null;

  const activeMandate = useMemo(() => {
    if (scope !== 'broker') return null;
    let cursor = activeFolder;
    const seen = new Set<string>();
    while (cursor && !seen.has(cursor._id)) {
      seen.add(cursor._id);
      if (cursor.projectId && mandateByProjectId[cursor.projectId]) {
        return mandateByProjectId[cursor.projectId];
      }
      if (cursor.projectCode && mandateByProjectId[cursor.projectCode]) {
        return mandateByProjectId[cursor.projectCode];
      }
      cursor = cursor.parentId ? dirMap[cursor.parentId] ?? null : null;
    }
    return null;
  }, [scope, activeFolder, mandateByProjectId, dirMap]);

  const breadcrumbs = useMemo(() => {
    const chain: RealEstateDirectory[] = [];
    const seen = new Set<string>();
    let cursor = currentFolderId;
    while (cursor && !seen.has(cursor) && dirMap[cursor]) {
      seen.add(cursor);
      chain.unshift(dirMap[cursor]);
      cursor = dirMap[cursor].parentId || null;
    }
    return chain;
  }, [currentFolderId, dirMap]);

  const activeCategory: DirectoryCategory = useMemo(() => {
    if (activeFolder) return normalizeCategory(activeFolder.category);
    if (categoryFilter !== 'all') return categoryFilter;
    return 'Residential';
  }, [activeFolder, categoryFilter]);

  const getUnitCategory = useCallback(
    (unit: RealEstateUnit): DirectoryCategory => {
      const folderCat = unit.folderId ? dirMap[unit.folderId]?.category : undefined;
      if (folderCat) return normalizeCategory(folderCat);
      const projCat = projectMap[unit.projectId]?.projectType;
      return normalizeCategory(projCat);
    },
    [dirMap, projectMap]
  );

  const getPropertyCategory = useCallback(
    (prop: RealEstateProperty): DirectoryCategory => {
      if (prop.category) return normalizeCategory(prop.category);
      const folderCat = prop.folderId ? dirMap[prop.folderId]?.category : undefined;
      if (folderCat) return normalizeCategory(folderCat);
      if (
        prop.propertyType === 'Office' ||
        prop.propertyType === 'Bare-Shell Office' ||
        prop.propertyType === 'Warm-Shell Office' ||
        prop.propertyType === 'Retail' ||
        prop.propertyType === 'Showroom' ||
        prop.propertyType === 'Warehouse' ||
        prop.propertyType === 'Industrial'
      ) {
        return 'Corporate';
      }
      if (
        prop.propertyType === 'Agricultural Land' ||
        prop.propertyType === 'Farm Plot' ||
        prop.propertyType === 'Orchard / Estate' ||
        prop.propertyType === 'Farmhouse Plot'
      ) {
        return 'Agricultural';
      }
      return 'Residential';
    },
    [dirMap]
  );

  const getFolderItemCount = useCallback(
    (dir: RealEstateDirectory): number => {
      const subCount = directories.filter((d) => d.parentId === dir._id).length;
      if (dir.kind === 'collection') {
        const linkedUnitCount = (dir.linkedUnitIds || []).filter((id) => Boolean(unitMap[id])).length;
        const linkedPropCount = (dir.linkedPropertyIds || []).filter((id) => Boolean(propertyMap[id])).length;
        return subCount + linkedUnitCount + linkedPropCount;
      }
      const directUnits = units.filter((u) => {
        if (u.folderId) return u.folderId === dir._id;
        return (
          dir.kind === 'project_root' &&
          (u.projectId === dir.projectCode || u.projectId === dir.projectId)
        );
      }).length;
      const directProps = properties.filter((p) => p.folderId === dir._id).length;
      return subCount + directUnits + directProps;
    },
    [directories, units, properties, unitMap, propertyMap]
  );

  const getFolderBreakdown = useCallback(
    (dir: RealEstateDirectory): DirectoryBreakdown => {
      const counts: DirectoryBreakdown = {
        total: 0,
        available: 0,
        held: 0,
        inDeal: 0,
        booked: 0,
        sold: 0
      };
      const recordItem = (status: string, deal?: RealEstateDeal) => {
        counts.total += 1;
        if (status === 'Available' || status === 'Active') counts.available += 1;
        else if (status === 'Held' || status === 'Reserved' || status === 'Under Offer') counts.held += 1;
        else if (status === 'Booked') counts.booked += 1;
        else if (status === 'Sold' || status === 'Rented') counts.sold += 1;
        if (isActiveDeal(deal)) counts.inDeal += 1;
      };

      if (dir.kind === 'collection') {
        for (const id of dir.linkedUnitIds || []) {
          const u = unitMap[id];
          if (u) recordItem(u.status, getDealForUnit(u));
        }
        for (const id of dir.linkedPropertyIds || []) {
          const p = propertyMap[id];
          if (p) recordItem(p.status, getDealForProperty(p));
        }
        return counts;
      }

      const branchIds = new Set<string>([dir._id]);
      const queue = [dir._id];
      while (queue.length > 0) {
        const curr = queue.shift() as string;
        for (const sub of directories) {
          if (sub.parentId === curr && !branchIds.has(sub._id)) {
            branchIds.add(sub._id);
            queue.push(sub._id);
          }
        }
      }

      for (const u of units) {
        const inFolder = u.folderId
          ? branchIds.has(u.folderId)
          : dir.kind === 'project_root' &&
            (u.projectId === dir.projectCode || u.projectId === dir.projectId);
        if (inFolder) recordItem(u.status, getDealForUnit(u));
      }
      if (scope === 'broker') {
        for (const p of properties) {
          if (p.folderId && branchIds.has(p.folderId)) {
            recordItem(p.status, getDealForProperty(p));
          }
        }
      }
      return counts;
    },
    [directories, units, properties, unitMap, propertyMap, scope, getDealForUnit, getDealForProperty]
  );

  // Descendant folders set for folder-scoped search
  const descendantFolderIds = useMemo(() => {
    if (!currentFolderId) return null;
    const set = new Set<string>([currentFolderId]);
    const queue = [currentFolderId];
    while (queue.length > 0) {
      const nextId = queue.shift() as string;
      for (const d of directories) {
        if (d.parentId === nextId && !set.has(d._id)) {
          set.add(d._id);
          queue.push(d._id);
        }
      }
    }
    return set;
  }, [currentFolderId, directories]);

  const queryLower = searchQuery.trim().toLowerCase();

  const matchesUnitQuery = useCallback(
    (u: RealEstateUnit) => {
      if (!queryLower) return true;
      const linkedDeal = getDealForUnit(u);
      return (
        u.unitNumber.toLowerCase().includes(queryLower) ||
        u.projectName.toLowerCase().includes(queryLower) ||
        u.tower.toLowerCase().includes(queryLower) ||
        u.unitType.toLowerCase().includes(queryLower) ||
        (u.surveyNumber || '').toLowerCase().includes(queryLower) ||
        (u.heldByBuyerName || '').toLowerCase().includes(queryLower) ||
        (linkedDeal?.clientName || '').toLowerCase().includes(queryLower) ||
        (linkedDeal?.dealNumber || '').toLowerCase().includes(queryLower) ||
        u.status.toLowerCase().includes(queryLower)
      );
    },
    [queryLower, getDealForUnit]
  );

  const matchesPropertyQuery = useCallback(
    (p: RealEstateProperty) => {
      if (!queryLower) return true;
      const linkedDeal = getDealForProperty(p);
      return (
        p.title.toLowerCase().includes(queryLower) ||
        p.propertyCode.toLowerCase().includes(queryLower) ||
        p.city.toLowerCase().includes(queryLower) ||
        p.community.toLowerCase().includes(queryLower) ||
        p.propertyType.toLowerCase().includes(queryLower) ||
        (p.inventoryCategory || '').toLowerCase().includes(queryLower) ||
        (p.surveyNumber || '').toLowerCase().includes(queryLower) ||
        (linkedDeal?.clientName || '').toLowerCase().includes(queryLower) ||
        (linkedDeal?.dealNumber || '').toLowerCase().includes(queryLower) ||
        p.status.toLowerCase().includes(queryLower)
      );
    },
    [queryLower, getDealForProperty]
  );

  const matchesConfigBucket = useCallback(
    (typeStr: string, bedrooms: number, cat: DirectoryCategory): boolean => {
      if (configFilter === 'all') return true;
      const lower = (typeStr || '').toLowerCase();
      if (configFilter === '1_2bhk') return bedrooms === 1 || bedrooms === 2 || lower.includes('1rk') || lower.includes('1bhk') || lower.includes('2bhk');
      if (configFilter === '3bhk') return bedrooms === 3 || lower.includes('3bhk');
      if (configFilter === '4bhk_plus') return bedrooms >= 4 || lower.includes('4bhk') || lower.includes('penthouse') || lower.includes('duplex') || lower.includes('triplex') || lower.includes('villa');
      if (configFilter === 'commercial') return cat === 'Corporate' || lower.includes('office') || lower.includes('retail') || lower.includes('showroom') || lower.includes('warehouse') || lower.includes('industrial');
      if (configFilter === 'plot') return cat === 'Agricultural' || lower.includes('plot') || lower.includes('land') || lower.includes('farm') || lower.includes('orchard');
      return true;
    },
    [configFilter]
  );

  const matchesBudgetBucket = useCallback(
    (price: number, listingType?: string): boolean => {
      if (budgetFilter === 'all') return true;
      if (budgetFilter === 'rental') return listingType === 'Rent' || price < 1000000;
      if (budgetFilter === 'under_1_5cr') return price <= 15000000;
      if (budgetFilter === '1_5_3_5cr') return price > 15000000 && price <= 35000000;
      if (budgetFilter === '3_5_6cr') return price > 35000000 && price <= 60000000;
      if (budgetFilter === 'above_6cr') return price > 60000000;
      return true;
    },
    [budgetFilter]
  );

  const parsedMinSqFt = useMemo(() => {
    const trimmed = minSqFt.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  }, [minSqFt]);

  const parsedMaxSqFt = useMemo(() => {
    const trimmed = maxSqFt.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  }, [maxSqFt]);

  const hasSqFtRange = parsedMinSqFt !== null || parsedMaxSqFt !== null;

  const matchesSqFtRange = useCallback(
    (sqFt: number): boolean => {
      if (parsedMinSqFt === null && parsedMaxSqFt === null) return true;
      if (sqFt <= 0) return false;
      if (parsedMinSqFt !== null && sqFt < parsedMinSqFt) return false;
      if (parsedMaxSqFt !== null && sqFt > parsedMaxSqFt) return false;
      return true;
    },
    [parsedMinSqFt, parsedMaxSqFt]
  );

  const isCrossFolderItemFilter =
    statusFilter !== 'all' ||
    (scope === 'broker' && sourceSegment !== 'all') ||
    configFilter !== 'all' ||
    budgetFilter !== 'all' ||
    hasSqFtRange ||
    ocOnly;

  const isBrokerFlatListOnly =
    scope === 'broker' && (flatMode || isCrossFolderItemFilter);
  const effectiveLayout: LayoutMode =
    scope !== 'broker' ? layoutMode : isBrokerFlatListOnly ? 'list' : layoutMode;

  const visibleFolders = useMemo(() => {
    if (flatMode || isCrossFolderItemFilter) return [];
    return directories
      .filter((d) => {
        if (categoryFilter !== 'all' && normalizeCategory(d.category) !== categoryFilter) {
          return false;
        }
        if (queryLower) {
          if (descendantFolderIds && !descendantFolderIds.has(d._id)) return false;
          if (d._id === currentFolderId) return false;
          return (
            d.name.toLowerCase().includes(queryLower) ||
            (d.projectCode || '').toLowerCase().includes(queryLower) ||
            d.category.toLowerCase().includes(queryLower)
          );
        }
        return (d.parentId || null) === currentFolderId;
      })
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  }, [flatMode, isCrossFolderItemFilter, directories, categoryFilter, queryLower, descendantFolderIds, currentFolderId]);

  const scopedBaseUnits = useMemo(() => {
    const base = units.filter((u) => {
      const cat = getUnitCategory(u);
      if (categoryFilter !== 'all' && cat !== categoryFilter) return false;
      if (scope === 'broker' && sourceSegment !== 'all' && sourceSegment !== 'mandate') {
        return false;
      }
      if (!matchesConfigBucket(u.unitType, 0, cat)) return false;
      if (!matchesBudgetBucket(u.totalAgreementValue)) return false;
      if (!matchesSqFtRange(getUnitSqFt(u))) return false;
      if (!matchesUnitQuery(u)) return false;

      if (flatMode) return true;

      if (activeFolder?.kind === 'collection') {
        const linked = new Set(activeFolder.linkedUnitIds || []);
        return linked.has(u._id);
      }

      if (queryLower || isCrossFolderItemFilter) {
        if (descendantFolderIds) {
          return (
            (u.folderId && descendantFolderIds.has(u.folderId)) ||
            (!u.folderId &&
              activeFolder?.kind === 'project_root' &&
              (u.projectId === activeFolder.projectCode || u.projectId === activeFolder.projectId))
          );
        }
        return true;
      }

      if (!currentFolderId) {
        const matchedProjectDir = directories.some(
          (d) => d.kind === 'project_root' && (d.projectCode === u.projectId || d.projectId === u.projectId)
        );
        return !u.folderId && !matchedProjectDir;
      }

      if (u.folderId) return u.folderId === currentFolderId;
      return (
        activeFolder?.kind === 'project_root' &&
        (u.projectId === activeFolder.projectCode || u.projectId === activeFolder.projectId)
      );
    });
    return base.sort((a, b) => a.floor - b.floor || a.unitNumber.localeCompare(b.unitNumber));
  }, [
    units,
    categoryFilter,
    getUnitCategory,
    scope,
    sourceSegment,
    matchesConfigBucket,
    matchesBudgetBucket,
    matchesSqFtRange,
    matchesUnitQuery,
    flatMode,
    activeFolder,
    queryLower,
    isCrossFolderItemFilter,
    descendantFolderIds,
    currentFolderId,
    directories
  ]);

  const scopedBaseProperties = useMemo(() => {
    if (scope !== 'broker') return [];
    const base = properties.filter((p) => {
      const cat = getPropertyCategory(p);
      if (categoryFilter !== 'all' && cat !== categoryFilter) return false;
      if (!matchesPropertySegment(p, sourceSegment)) return false;
      if (!matchesConfigBucket(p.propertyType, p.bedrooms, cat)) return false;
      if (!matchesBudgetBucket(p.price, p.listingType)) return false;
      if (!matchesSqFtRange(getPropertySqFt(p))) return false;
      if (!matchesPropertyQuery(p)) return false;

      if (flatMode) return true;

      if (activeFolder?.kind === 'collection') {
        const linked = new Set(activeFolder.linkedPropertyIds || []);
        return linked.has(p._id);
      }

      if (queryLower || isCrossFolderItemFilter) {
        if (descendantFolderIds) {
          return Boolean(p.folderId && descendantFolderIds.has(p.folderId));
        }
        return true;
      }

      if (!currentFolderId) {
        return !p.folderId;
      }
      return p.folderId === currentFolderId;
    });
    return base.sort((a, b) => a.title.localeCompare(b.title));
  }, [
    scope,
    properties,
    categoryFilter,
    getPropertyCategory,
    matchesPropertySegment,
    sourceSegment,
    matchesConfigBucket,
    matchesBudgetBucket,
    matchesSqFtRange,
    matchesPropertyQuery,
    flatMode,
    activeFolder,
    queryLower,
    isCrossFolderItemFilter,
    descendantFolderIds,
    currentFolderId
  ]);

  // Subtree counts for Root folder overview and segment pill totals
  const segmentBreakdown = useMemo<DirectoryBreakdown>(() => {
    const out: DirectoryBreakdown = {
      total: 0,
      available: 0,
      held: 0,
      inDeal: 0,
      booked: 0,
      sold: 0
    };
    const isRootOverview = !flatMode && !currentFolderId && !isCrossFolderItemFilter && !queryLower;
    const countUnits = isRootOverview
      ? units.filter((u) => {
          if (categoryFilter !== 'all' && getUnitCategory(u) !== categoryFilter) return false;
          if (scope === 'broker' && sourceSegment !== 'all' && sourceSegment !== 'mandate') return false;
          return true;
        })
      : scopedBaseUnits;
    const countProps =
      scope !== 'broker'
        ? []
        : isRootOverview
          ? properties.filter((p) => {
              if (categoryFilter !== 'all' && getPropertyCategory(p) !== categoryFilter) return false;
              return matchesPropertySegment(p, sourceSegment);
            })
          : scopedBaseProperties;

    for (const u of countUnits) {
      const deal = getDealForUnit(u);
      out.total += 1;
      if (matchesStatusBucket(u.status, deal, 'available')) out.available += 1;
      if (matchesStatusBucket(u.status, deal, 'held')) out.held += 1;
      if (matchesStatusBucket(u.status, deal, 'in_deal')) out.inDeal += 1;
      if (matchesStatusBucket(u.status, deal, 'booked')) out.booked += 1;
      if (matchesStatusBucket(u.status, deal, 'sold')) out.sold += 1;
    }
    for (const p of countProps) {
      const deal = getDealForProperty(p);
      out.total += 1;
      if (matchesStatusBucket(p.status, deal, 'available')) out.available += 1;
      if (matchesStatusBucket(p.status, deal, 'held')) out.held += 1;
      if (matchesStatusBucket(p.status, deal, 'in_deal')) out.inDeal += 1;
      if (matchesStatusBucket(p.status, deal, 'booked')) out.booked += 1;
      if (matchesStatusBucket(p.status, deal, 'sold')) out.sold += 1;
    }
    return out;
  }, [
    flatMode,
    currentFolderId,
    isCrossFolderItemFilter,
    queryLower,
    units,
    properties,
    scopedBaseUnits,
    scopedBaseProperties,
    categoryFilter,
    getUnitCategory,
    getPropertyCategory,
    scope,
    sourceSegment,
    matchesPropertySegment,
    getDealForUnit,
    getDealForProperty,
    matchesStatusBucket
  ]);

  const visibleUnits = useMemo(() => {
    return scopedBaseUnits.filter((u) => {
      if (ocOnly && !u.isOcReceived) return false;
      const deal = getDealForUnit(u);
      return matchesStatusBucket(u.status, deal, statusFilter);
    });
  }, [scopedBaseUnits, ocOnly, getDealForUnit, matchesStatusBucket, statusFilter]);

  const visibleProperties = useMemo(() => {
    if (scope !== 'broker') return [];
    return scopedBaseProperties.filter((p) => {
      const deal = getDealForProperty(p);
      return matchesStatusBucket(p.status, deal, statusFilter);
    });
  }, [scope, scopedBaseProperties, getDealForProperty, matchesStatusBucket, statusFilter]);

  const filterContextMetrics = useMemo(() => {
    const segCounts: Record<SourceSegment, number> = {
      all: 0,
      mandate: 0,
      primary: 0,
      resale: 0,
      co_broking: 0,
      rental: 0,
    };
    const catCounts: Record<'all' | DirectoryCategory, number> = {
      all: 0,
      Residential: 0,
      Corporate: 0,
      Agricultural: 0,
    };
    let ocCount = 0;

    const inActiveLocationUnit = (u: RealEstateUnit) => {
      if (flatMode || !currentFolderId) return true;
      if (activeFolder?.kind === 'collection') {
        return (activeFolder.linkedUnitIds || []).includes(u._id);
      }
      if (descendantFolderIds) {
        return Boolean(
          (u.folderId && descendantFolderIds.has(u.folderId)) ||
            (!u.folderId &&
              activeFolder?.kind === 'project_root' &&
              (u.projectId === activeFolder.projectCode || u.projectId === activeFolder.projectId))
        );
      }
      return true;
    };

    const inActiveLocationProp = (p: RealEstateProperty) => {
      if (scope !== 'broker') return false;
      if (flatMode || !currentFolderId) return true;
      if (activeFolder?.kind === 'collection') {
        return (activeFolder.linkedPropertyIds || []).includes(p._id);
      }
      if (descendantFolderIds) {
        return Boolean(p.folderId && descendantFolderIds.has(p.folderId));
      }
      return true;
    };

    for (const u of units) {
      if (!inActiveLocationUnit(u)) continue;
      segCounts.all += 1;
      segCounts.mandate += 1;
      const cat = getUnitCategory(u);
      catCounts.all += 1;
      catCounts[cat] += 1;
      if (u.isOcReceived) ocCount += 1;
    }

    if (scope === 'broker') {
      for (const p of properties) {
        if (!inActiveLocationProp(p)) continue;
        segCounts.all += 1;
        if (matchesPropertySegment(p, 'primary')) segCounts.primary += 1;
        else if (matchesPropertySegment(p, 'co_broking')) segCounts.co_broking += 1;
        else if (matchesPropertySegment(p, 'rental')) segCounts.rental += 1;
        else if (matchesPropertySegment(p, 'resale')) segCounts.resale += 1;
        const cat = getPropertyCategory(p);
        catCounts.all += 1;
        catCounts[cat] += 1;
        if (p.isOcReceived) ocCount += 1;
      }
    }

    return {
      segmentCounts: segCounts,
      categoryCounts: catCounts,
      ocReadyCount: ocCount,
    };
  }, [
    units,
    properties,
    scope,
    flatMode,
    currentFolderId,
    activeFolder,
    descendantFolderIds,
    getUnitCategory,
    getPropertyCategory,
    matchesPropertySegment,
  ]);

  const portfolioKpiStats = useMemo(() => {
    let total = 0;
    let available = 0;
    let availableValue = 0;
    let held = 0;
    let inDeal = 0;
    let booked = 0;
    let sold = 0;
    let ocReady = 0;

    for (const u of units) {
      total += 1;
      const deal = getDealForUnit(u);
      if (matchesStatusBucket(u.status, deal, 'available')) {
        available += 1;
        availableValue += u.totalAgreementValue || 0;
      }
      if (matchesStatusBucket(u.status, deal, 'held')) held += 1;
      if (matchesStatusBucket(u.status, deal, 'in_deal')) inDeal += 1;
      if (matchesStatusBucket(u.status, deal, 'booked')) booked += 1;
      if (matchesStatusBucket(u.status, deal, 'sold')) sold += 1;
      if (u.isOcReceived) ocReady += 1;
    }

    if (scope === 'broker') {
      for (const p of properties) {
        total += 1;
        const deal = getDealForProperty(p);
        if (matchesStatusBucket(p.status, deal, 'available')) {
          available += 1;
          availableValue += p.price || 0;
        }
        if (matchesStatusBucket(p.status, deal, 'held')) held += 1;
        if (matchesStatusBucket(p.status, deal, 'in_deal')) inDeal += 1;
        if (matchesStatusBucket(p.status, deal, 'booked')) booked += 1;
        if (matchesStatusBucket(p.status, deal, 'sold')) sold += 1;
        if (p.isOcReceived) ocReady += 1;
      }
    }

    const mandateCount =
      mandates.length || directories.filter((d) => d.kind === 'project_root').length;

    return {
      total,
      available,
      availableValue,
      held,
      inDeal,
      booked,
      sold,
      ocReady,
      mandateCount,
      directCount: properties.length,
    };
  }, [
    units,
    properties,
    mandates,
    directories,
    scope,
    getDealForUnit,
    getDealForProperty,
    matchesStatusBucket,
  ]);

  const activeFilterCount =
    (statusFilter !== 'all' ? 1 : 0) +
    (scope === 'broker' && sourceSegment !== 'all' ? 1 : 0) +
    (categoryFilter !== 'all' ? 1 : 0) +
    (configFilter !== 'all' ? 1 : 0) +
    (budgetFilter !== 'all' ? 1 : 0) +
    (hasSqFtRange ? 1 : 0) +
    (ocOnly ? 1 : 0);

  const handleResetAllFilters = useCallback(() => {
    setStatusFilter('all');
    setSourceSegment('all');
    setCategoryFilter('all');
    setConfigFilter('all');
    setBudgetFilter('all');
    setMinSqFt('');
    setMaxSqFt('');
    setOcOnly(false);
    setSearchQuery('');
  }, []);

  const orderedVisibleKeys = useMemo(() => {
    const keys = visibleFolders.map((d) => `dir:${d._id}`);
    for (const u of visibleUnits) keys.push(`unit:${u._id}`);
    for (const p of visibleProperties) keys.push(`prop:${p._id}`);
    return keys;
  }, [visibleFolders, visibleUnits, visibleProperties]);

  const clearSelection = useCallback(() => {
    setSelectedKeys([]);
    setLastSelectedKey(null);
    setInspectorKey(null);
    setInspectorOpen(false);
    setContextMenu(null);
  }, []);

  // Recover gracefully back to Root if the currently opened folder is deleted or unmounted externally
  useEffect(() => {
    if (loading || currentFolderId === null) return;
    if (directories.some((d) => d._id === currentFolderId)) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      setNavHistory({ items: [null], idx: 0 });
      clearSelection();
    });
    return () => {
      active = false;
    };
  }, [loading, currentFolderId, directories, clearSelection]);

  const navigateToFolder = useCallback((targetId: string | null) => {
    setFlatMode(false);
    setNavHistory((prev) => {
      const sliced = prev.items.slice(0, prev.idx + 1);
      if (sliced[sliced.length - 1] === targetId) return prev;
      const next = [...sliced, targetId];
      return { items: next, idx: next.length - 1 };
    });
    setSelectedKeys([]);
    setLastSelectedKey(null);
    setInspectorKey(null);
    setInspectorOpen(false);
    setContextMenu(null);
  }, []);

  const openPreviewForKey = useCallback((key: string) => {
    setSelectedKeys([key]);
    setLastSelectedKey(key);
    setInspectorKey(key);
    setInspectorOpen(true);
    setContextMenu(null);
  }, []);

  const goBack = () => {
    if (!canGoBack) return;
    setNavHistory((prev) => ({ ...prev, idx: Math.max(0, prev.idx - 1) }));
    setFlatMode(false);
    clearSelection();
  };

  const goForward = () => {
    if (!canGoForward) return;
    setNavHistory((prev) => ({
      ...prev,
      idx: Math.min(prev.items.length - 1, prev.idx + 1)
    }));
    setFlatMode(false);
    clearSelection();
  };

  const handleSelectKey = (e: React.MouseEvent, key: string) => {
    e.stopPropagation();
    setContextMenu(null);

    if (e.shiftKey && lastSelectedKey) {
      const startIdx = orderedVisibleKeys.indexOf(lastSelectedKey);
      const endIdx = orderedVisibleKeys.indexOf(key);
      if (startIdx !== -1 && endIdx !== -1) {
        const [from, to] = startIdx <= endIdx ? [startIdx, endIdx] : [endIdx, startIdx];
        setSelectedKeys(orderedVisibleKeys.slice(from, to + 1));
        setInspectorKey(key);
        return;
      }
    }

    if (e.metaKey || e.ctrlKey) {
      setSelectedKeys((prev) => {
        const exists = prev.includes(key);
        const next = exists ? prev.filter((k) => k !== key) : [...prev, key];
        setInspectorKey(next.length > 0 ? next[next.length - 1] : null);
        return next;
      });
      setLastSelectedKey(key);
      return;
    }

    setSelectedKeys([key]);
    setLastSelectedKey(key);
    setInspectorKey(key);
  };

  const handleContextMenu = (e: React.MouseEvent, key: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (!selectedKeys.includes(key)) {
      setSelectedKeys([key]);
      setLastSelectedKey(key);
    }
    setInspectorKey(key);
    const maxW = typeof window !== 'undefined' ? window.innerWidth : 1200;
    const maxH = typeof window !== 'undefined' ? window.innerHeight : 800;
    setContextMenu({
      x: Math.max(8, Math.min(e.clientX, maxW - 220)),
      y: Math.max(8, Math.min(e.clientY, maxH - 280)),
      key
    });
  };

  // Breakdown selected keys by entity type
  const { selectedFolderIds, selectedUnitIds, selectedPropertyIds } = useMemo(() => {
    const folderIds: string[] = [];
    const unitIds: string[] = [];
    const propertyIds: string[] = [];
    for (const key of selectedKeys) {
      if (key.startsWith('dir:')) folderIds.push(key.slice(4));
      else if (key.startsWith('unit:')) unitIds.push(key.slice(5));
      else if (key.startsWith('prop:')) propertyIds.push(key.slice(5));
    }
    return {
      selectedFolderIds: folderIds,
      selectedUnitIds: unitIds,
      selectedPropertyIds: propertyIds
    };
  }, [selectedKeys]);

  // Shared drop-eligibility check used by both hover rings and drop execution
  const canDropKeysOnTarget = useCallback(
    (keys: string[], targetFolderId: string | null): boolean => {
      if (keys.length === 0) return false;
      const folderIds: string[] = [];
      for (const k of keys) {
        if (k.startsWith('dir:')) folderIds.push(k.slice(4));
      }
      if (targetFolderId === null) {
        return flatMode || currentFolderId !== null;
      }
      const targetDir = dirMap[targetFolderId];
      if (!targetDir) return false;
      if (targetDir.kind === 'collection' && folderIds.length > 0) return false;
      if (folderIds.length > 0) {
        if (folderIds.includes(targetFolderId)) return false;
        const draggedSet = new Set(folderIds);
        let cursor: RealEstateDirectory | undefined = targetDir;
        const seen = new Set<string>();
        while (cursor && !seen.has(cursor._id)) {
          seen.add(cursor._id);
          if (draggedSet.has(cursor._id)) return false;
          cursor = cursor.parentId ? dirMap[cursor.parentId] : undefined;
        }
      }
      return true;
    },
    [dirMap, flatMode, currentFolderId]
  );

  const isValidDropTarget = useCallback(
    (targetFolderId: string | null) => canDropKeysOnTarget(draggingKeys, targetFolderId),
    [canDropKeysOnTarget, draggingKeys]
  );

  // Move execution for DnD or bulk modal
  const executeMove = async (
    payload: { folderIds: string[]; unitIds: string[]; propertyIds: string[] },
    targetFolderId: string | null
  ) => {
    if (
      payload.folderIds.length === 0 &&
      payload.unitIds.length === 0 &&
      payload.propertyIds.length === 0
    ) {
      return;
    }
    if (targetFolderId && payload.folderIds.includes(targetFolderId)) {
      return;
    }
    try {
      const res = await apiClient<{ success: boolean; linkedToCollection?: boolean }>(
        '/api/real-estate/directories/move',
        {
          method: 'PATCH',
          body: JSON.stringify({
            ...payload,
            targetFolderId
          })
        }
      );
      const movedCount = payload.folderIds.length + payload.unitIds.length + payload.propertyIds.length;
      const destLabel = targetFolderId ? dirMap[targetFolderId]?.name || 'folder' : 'Root';
      showToast(
        res?.linkedToCollection
          ? `Added ${movedCount} item${movedCount > 1 ? 's' : ''} to shortlist "${destLabel}"`
          : `Moved ${movedCount} item${movedCount > 1 ? 's' : ''} to ${destLabel}`
      );
      setSelectedKeys([]);
      setInspectorKey(null);
      await fetchExplorerData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to move items', 'error');
    }
  };

  const handleDragStart = (e: React.DragEvent, key: string) => {
    const keysToDrag = selectedKeys.includes(key) ? selectedKeys : [key];
    setDraggingKeys(keysToDrag);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', JSON.stringify(keysToDrag));
  };

  const handleDragEnd = useCallback(() => {
    setDraggingKeys([]);
    setDropTargetFolderId(undefined);
  }, []);

  const handleDropOnFolder = async (e: React.DragEvent, targetFolderId: string | null) => {
    e.preventDefault();
    e.stopPropagation();
    setDropTargetFolderId(undefined);

    let keys = draggingKeys;
    if (keys.length === 0) {
      try {
        const raw = e.dataTransfer.getData('text/plain');
        if (raw) keys = JSON.parse(raw);
      } catch {
        keys = [];
      }
    }
    setDraggingKeys([]);
    if (!Array.isArray(keys) || keys.length === 0) return;
    if (!canDropKeysOnTarget(keys, targetFolderId)) return;

    const folderIds: string[] = [];
    const unitIds: string[] = [];
    const propertyIds: string[] = [];
    for (const k of keys) {
      if (k.startsWith('dir:')) folderIds.push(k.slice(4));
      else if (k.startsWith('unit:')) unitIds.push(k.slice(5));
      else if (k.startsWith('prop:')) propertyIds.push(k.slice(5));
    }
    await executeMove({ folderIds, unitIds, propertyIds }, targetFolderId);
  };

  const handleRemoveFromShortlist = async (payload: {
    unitIds?: string[];
    propertyIds?: string[];
  }) => {
    if (!activeFolder || activeFolder.kind !== 'collection') return;
    const removeUnits = new Set(payload.unitIds || []);
    const removeProps = new Set(payload.propertyIds || []);
    const nextLinkedUnitIds = (activeFolder.linkedUnitIds || []).filter((id) => !removeUnits.has(id));
    const nextLinkedPropertyIds = (activeFolder.linkedPropertyIds || []).filter(
      (id) => !removeProps.has(id)
    );
    try {
      await apiClient(`/api/real-estate/directories/${activeFolder._id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          linkedUnitIds: nextLinkedUnitIds,
          linkedPropertyIds: nextLinkedPropertyIds
        })
      });
      clearSelection();
      showToast('Removed from shortlist (inventory record preserved)');
      await fetchExplorerData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update shortlist', 'error');
    }
  };

  const handleToggleVisibility = async (payload: {
    folderIds?: string[];
    unitIds?: string[];
    propertyIds?: string[];
    isPublicHidden: boolean;
  }) => {
    try {
      await apiClient('/api/real-estate/directories/visibility', {
        method: 'PATCH',
        body: JSON.stringify(payload)
      });
      showToast(
        payload.isPublicHidden
          ? 'Hidden from public showcase links'
          : 'Visible on public showcase links'
      );
      await fetchExplorerData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Visibility update failed', 'error');
    }
  };

  const getShareQueryForItem = useCallback(
    (folderId?: string | null, projectIdOrCode?: string): string => {
      const candidateDirs: (RealEstateDirectory | undefined)[] = [
        activeFolder || undefined,
        folderId ? dirMap[folderId] : undefined,
        projectIdOrCode
          ? directories.find(
              (d) =>
                d.kind === 'project_root' &&
                (d.projectCode === projectIdOrCode || d.projectId === projectIdOrCode)
            )
          : undefined
      ];
      for (const dir of candidateDirs) {
        if (dir && dir.sharePolicy?.isEnabled && !dir.sharePolicy?.revokedAt && dir.sharePolicy?.shareSlug) {
          return `?dir=${encodeURIComponent(dir.sharePolicy.shareSlug)}`;
        }
      }
      return '';
    },
    [activeFolder, dirMap, directories]
  );

  const handleShareSingleLink = (relativeOrAbsoluteUrl: string) => {
    const fullUrl =
      relativeOrAbsoluteUrl.startsWith('http') || typeof window === 'undefined'
        ? relativeOrAbsoluteUrl
        : `${window.location.origin}${relativeOrAbsoluteUrl}`;
    navigator.clipboard.writeText(fullUrl);
    showToast('Public link copied to clipboard');
  };

  const handleShareSelection = async () => {
    if (selectedFolderIds.length === 1 && selectedUnitIds.length === 0 && selectedPropertyIds.length === 0) {
      const folder = dirMap[selectedFolderIds[0]];
      if (folder) setShareDirectory(folder);
      return;
    }
    if (selectedUnitIds.length === 0 && selectedPropertyIds.length === 0) {
      showToast('Select 1 folder or 1+ items to share a curated link', 'info');
      return;
    }

    try {
      setCreatingShortlist(true);
      const count = selectedUnitIds.length + selectedPropertyIds.length;
      const defaultName =
        scope === 'developer'
          ? `Shared Units (${count})`
          : `Client Shortlist (${count})`;
      const res = await apiClient<{ success: boolean; directory: RealEstateDirectory }>(
        '/api/real-estate/directories',
        {
          method: 'POST',
          body: JSON.stringify({
            scope,
            name: defaultName,
            kind: 'collection',
            category: activeCategory,
            linkedUnitIds: selectedUnitIds,
            linkedPropertyIds: selectedPropertyIds
          })
        }
      );
      await fetchExplorerData();
      if (res?.directory) {
        setShareDirectory(res.directory);
        showToast(`Created shareable shortlist "${defaultName}"`);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create shortlist link', 'error');
    } finally {
      setCreatingShortlist(false);
    }
  };

  const resolveDeleteAnchor = (
    trigger?: React.MouseEvent<HTMLElement> | HTMLElement | DOMRect | null
  ): { anchorEl: HTMLElement | null; anchorRect: DOMRect | null } => {
    if (!trigger) return { anchorEl: null, anchorRect: null };
    if (typeof DOMRect !== 'undefined' && trigger instanceof DOMRect) {
      return { anchorEl: null, anchorRect: trigger };
    }
    if ('currentTarget' in trigger && trigger.currentTarget) {
      return {
        anchorEl: trigger.currentTarget,
        anchorRect: trigger.currentTarget.getBoundingClientRect()
      };
    }
    if (trigger instanceof HTMLElement) {
      return { anchorEl: trigger, anchorRect: trigger.getBoundingClientRect() };
    }
    return { anchorEl: null, anchorRect: null };
  };

  const requestDeleteFolder = useCallback(
    (
      dir: RealEstateDirectory,
      trigger?: React.MouseEvent<HTMLElement> | HTMLElement | DOMRect | null
    ) => {
      const anchor = resolveDeleteAnchor(trigger);
      if (dir.kind === 'project_root' && dir.projectId) {
        const proj = projectMap[dir.projectId] || projectMap[dir.projectCode || ''];
        if (proj) {
          setConfirmState({
            title: `Delete Project "${proj.name}"`,
            description:
              'This deletes the Master Project record and removes its root folder reference. Existing units are unfiled safely unless manually removed.',
            confirmLabel: 'Delete Project',
            ...anchor,
            onConfirm: async () => {
              await apiClient(`/api/real-estate/projects/${proj._id}`, { method: 'DELETE' });
              if (currentFolderId === dir._id) navigateToFolder(null);
              clearSelection();
              showToast(`Deleted project "${proj.name}"`);
              await fetchExplorerData();
            }
          });
          return;
        }
      }
      setConfirmState({
        title: `Delete Folder "${dir.name}"`,
        description:
          'Subfolders and items inside this folder will be moved up to the parent level cleanly without losing data.',
        confirmLabel: 'Delete Folder',
        ...anchor,
        onConfirm: async () => {
          await apiClient(`/api/real-estate/directories/${dir._id}`, { method: 'DELETE' });
          if (currentFolderId === dir._id) navigateToFolder(dir.parentId || null);
          clearSelection();
          showToast(`Deleted folder "${dir.name}"`);
          await fetchExplorerData();
        }
      });
    },
    [projectMap, currentFolderId, navigateToFolder, clearSelection, showToast, fetchExplorerData]
  );

  const requestDeleteUnit = useCallback(
    (
      unit: RealEstateUnit,
      trigger?: React.MouseEvent<HTMLElement> | HTMLElement | DOMRect | null
    ) => {
      const anchor = resolveDeleteAnchor(trigger);
      setConfirmState({
        title: `Delete Unit "${unit.unitNumber}"`,
        description: `Remove unit ${unit.unitNumber} from ${unit.projectName}. This cannot be undone.`,
        confirmLabel: 'Delete Unit',
        ...anchor,
        onConfirm: async () => {
          await apiClient(`/api/real-estate/inventory/${unit._id}`, { method: 'DELETE' });
          clearSelection();
          showToast(`Deleted unit "${unit.unitNumber}"`);
          await fetchExplorerData();
        }
      });
    },
    [clearSelection, fetchExplorerData, showToast]
  );

  const requestDeleteProperty = useCallback(
    (
      prop: RealEstateProperty,
      trigger?: React.MouseEvent<HTMLElement> | HTMLElement | DOMRect | null
    ) => {
      const anchor = resolveDeleteAnchor(trigger);
      setConfirmState({
        title: `Delete Property "${prop.title}"`,
        description: `Remove ${prop.title} (${prop.propertyCode}) from your inventory. This cannot be undone.`,
        confirmLabel: 'Delete Property',
        ...anchor,
        onConfirm: async () => {
          await apiClient(`/api/real-estate/properties/${prop._id}`, { method: 'DELETE' });
          clearSelection();
          showToast(`Deleted "${prop.title}"`);
          await fetchExplorerData();
        }
      });
    },
    [clearSelection, fetchExplorerData, showToast]
  );

  const handleEditKey = useCallback(
    (key: string) => {
      if (key.startsWith('dir:')) {
        const dir = dirMap[key.slice(4)];
        if (!dir) return;
        const proj =
          (dir.projectId && projectMap[dir.projectId]) ||
          (dir.projectCode && projectMap[dir.projectCode]) ||
          undefined;
        if (dir.kind === 'project_root' && proj) {
          setEditingProject(proj);
          setProjectModalOpen(true);
        } else {
          setEditingFolder(dir);
          setFolderModalOpen(true);
        }
        return;
      }
      if (key.startsWith('unit:')) {
        const unit = unitMap[key.slice(5)];
        if (!unit) return;
        setEditingUnit(unit);
        setEditingProperty(null);
        setItemModalKind('unit');
        setItemModalOpen(true);
        return;
      }
      if (key.startsWith('prop:')) {
        const prop = propertyMap[key.slice(5)];
        if (!prop) return;
        setEditingUnit(null);
        setEditingProperty(prop);
        setItemModalKind('property');
        setItemModalOpen(true);
      }
    },
    [dirMap, projectMap, unitMap, propertyMap]
  );

  const handleCreateDealFromUnit = useCallback(
    (unit: RealEstateUnit) => {
      setCreateDealTarget({ unit });
    },
    []
  );

  const sendWhatsAppPitch = useCallback(
    (pitchText: string, phone?: string) => {
      const cleanPhone = (phone || '').replace(/[^0-9]/g, '');
      const base = cleanPhone ? `https://wa.me/${cleanPhone}` : 'https://wa.me/';
      window.open(`${base}?text=${encodeURIComponent(pitchText)}`, '_blank');
      showToast(cleanPhone ? 'Opened WhatsApp pitch to buyer' : 'Opened WhatsApp pitch composer');
    },
    [showToast]
  );

  const copyWhatsAppPitch = useCallback(
    (pitchText: string) => {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        void navigator.clipboard.writeText(pitchText);
        showToast('Formatted client pitch copied');
      }
    },
    [showToast]
  );

  const requestDeleteSelection = useCallback(
    (trigger?: React.MouseEvent<HTMLElement>) => {
      if (selectedKeys.length === 0) return;
      const anchor = resolveDeleteAnchor(trigger);
      if (selectedKeys.length === 1) {
        const only = selectedKeys[0];
        if (only.startsWith('dir:')) {
          const dir = dirMap[only.slice(4)];
          if (dir) requestDeleteFolder(dir, anchor.anchorEl);
        } else if (only.startsWith('unit:')) {
          const unit = unitMap[only.slice(5)];
          if (unit) requestDeleteUnit(unit, anchor.anchorEl);
        } else if (only.startsWith('prop:')) {
          const prop = propertyMap[only.slice(5)];
          if (prop) requestDeleteProperty(prop, anchor.anchorEl);
        }
        return;
      }

      const total = selectedKeys.length;
      const folderIdsToDelete = selectedKeys.filter((k) => k.startsWith('dir:')).map((k) => k.slice(4));
      const unitIdsToDelete = selectedKeys.filter((k) => k.startsWith('unit:')).map((k) => k.slice(5));
      const propIdsToDelete = selectedKeys.filter((k) => k.startsWith('prop:')).map((k) => k.slice(5));

      setConfirmState({
        title: `Delete ${total} Selected Items`,
        description:
          'Selected projects, shortlists, units, or properties will be deleted. Subfolders and units inside regular deleted folders move up one level safely.',
        confirmLabel: `Delete ${total} Items`,
        ...anchor,
      onConfirm: async () => {
        for (const id of folderIdsToDelete) {
          const dir = dirMap[id];
          if (!dir) continue;
          const proj =
            dir.kind === 'project_root'
              ? (dir.projectId && projectMap[dir.projectId]) ||
                (dir.projectCode && projectMap[dir.projectCode])
              : undefined;
          if (proj) {
            await apiClient(`/api/real-estate/projects/${proj._id}`, { method: 'DELETE' });
          } else {
            await apiClient(`/api/real-estate/directories/${dir._id}`, { method: 'DELETE' });
          }
        }
        await Promise.all([
          ...unitIdsToDelete.map((id) =>
            apiClient(`/api/real-estate/inventory/${id}`, { method: 'DELETE' })
          ),
          ...propIdsToDelete.map((id) =>
            apiClient(`/api/real-estate/properties/${id}`, { method: 'DELETE' })
          )
        ]);
        clearSelection();
        showToast(`Deleted ${total} selected items`);
        await fetchExplorerData();
      }
    });
  }, [
    selectedKeys,
    dirMap,
    projectMap,
    unitMap,
    propertyMap,
    requestDeleteFolder,
    requestDeleteUnit,
    requestDeleteProperty,
    clearSelection,
    showToast,
    fetchExplorerData
  ]);

  // Build selected entity object for InspectorPane
  const inspectorSelection = useMemo(() => {
    if (!inspectorKey) return null;
    if (inspectorKey.startsWith('dir:')) {
      const directory = dirMap[inspectorKey.slice(4)];
      if (!directory) return null;
      const project =
        (directory.projectId && projectMap[directory.projectId]) ||
        (directory.projectCode && projectMap[directory.projectCode]) ||
        undefined;
      const mandate =
        (directory.projectId && mandateByProjectId[directory.projectId]) ||
        (directory.projectCode && mandateByProjectId[directory.projectCode]) ||
        undefined;
      return {
        kind: 'folder' as const,
        directory,
        project,
        mandate,
        childCount: getFolderItemCount(directory),
        breakdown: getFolderBreakdown(directory)
      };
    }
    if (inspectorKey.startsWith('unit:')) {
      const unit = unitMap[inspectorKey.slice(5)];
      if (!unit) return null;
      return {
        kind: 'unit' as const,
        unit,
        deal: getDealForUnit(unit),
        holdMinutesLeft: getHoldMinsLeft(unit)
      };
    }
    if (inspectorKey.startsWith('prop:')) {
      const property = propertyMap[inspectorKey.slice(5)];
      if (!property) return null;
      return {
        kind: 'property' as const,
        property,
        deal: getDealForProperty(property)
      };
    }
    return null;
  }, [
    inspectorKey,
    dirMap,
    projectMap,
    mandateByProjectId,
    getFolderItemCount,
    getFolderBreakdown,
    unitMap,
    propertyMap,
    getDealForUnit,
    getDealForProperty,
    getHoldMinsLeft
  ]);

  const showBrokerFloorStack =
    scope === 'broker' &&
    !flatMode &&
    effectiveLayout === 'icons' &&
    (activeFolder?.kind === 'tower' ||
      (activeFolder?.kind === 'project_root' && visibleUnits.length > 0));

  // Stacking View Grouping (Tower -> Descending Floors -> Units across Developer & Broker Mandates)
  const stackingGroups = useMemo(() => {
    if (effectiveLayout !== 'stacking' && !showBrokerFloorStack) return [];
    const byTower = new Map<string, Map<number, RealEstateUnit[]>>();
    for (const u of visibleUnits) {
      const towerName = u.tower || activeFolder?.name || 'Wing A';
      if (!byTower.has(towerName)) byTower.set(towerName, new Map());
      const floorMap = byTower.get(towerName)!;
      const fl = Number.isFinite(u.floor) ? u.floor : 0;
      if (!floorMap.has(fl)) floorMap.set(fl, []);
      floorMap.get(fl)!.push(u);
    }
    return Array.from(byTower.entries()).map(([tower, floorMap]) => ({
      tower,
      floors: Array.from(floorMap.entries())
        .sort((a, b) => b[0] - a[0])
        .map(([floor, items]) => ({
          floor,
          units: items.sort((a, b) => a.unitNumber.localeCompare(b.unitNumber))
        }))
    }));
  }, [effectiveLayout, showBrokerFloorStack, visibleUnits, activeFolder?.name]);

  const useRootDeveloperSections =
    scope === 'broker' &&
    !currentFolderId &&
    !flatMode &&
    !isCrossFolderItemFilter &&
    !queryLower;

  const rootDeveloperSections = useMemo(() => {
    if (!useRootDeveloperSections) {
      return {
        developerSections: [] as { developerName: string; dirs: RealEstateDirectory[] }[],
        otherRootFolders: [] as RealEstateDirectory[]
      };
    }
    const devGroups = new Map<string, { developerName: string; dirs: RealEstateDirectory[] }>();
    const otherRootFolders: RealEstateDirectory[] = [];
    for (const dir of visibleFolders) {
      if (dir.kind === 'project_root') {
        const proj =
          (dir.projectId && projectMap[dir.projectId]) ||
          (dir.projectCode && projectMap[dir.projectCode]) ||
          undefined;
        const mandate =
          (dir.projectId && mandateByProjectId[dir.projectId]) ||
          (dir.projectCode && mandateByProjectId[dir.projectCode]) ||
          undefined;
        const rawDevName = (proj?.developerName || mandate?.developerName || 'Developer Mandates').trim();
        const devKey = rawDevName.toLowerCase();
        let grp = devGroups.get(devKey);
        if (!grp) {
          grp = { developerName: rawDevName, dirs: [] };
          devGroups.set(devKey, grp);
        }
        grp.dirs.push(dir);
      } else {
        otherRootFolders.push(dir);
      }
    }
    return {
      developerSections: Array.from(devGroups.values()),
      otherRootFolders
    };
  }, [useRootDeveloperSections, visibleFolders, projectMap, mandateByProjectId]);

  const toggleListSort = useCallback(
    (key: Exclude<ListSortKey, 'default'>) => {
      if (listSortKey === key) {
        if (listSortDir === 'asc') {
          setListSortDir('desc');
        } else {
          setListSortKey('default');
          setListSortDir('asc');
        }
      } else {
        setListSortKey(key);
        setListSortDir('asc');
      }
    },
    [listSortKey, listSortDir]
  );

  const sortedListFolders = useMemo(() => {
    if (listSortKey === 'default') return visibleFolders;
    const mult = listSortDir === 'asc' ? 1 : -1;
    return [...visibleFolders].sort((a, b) => {
      if (listSortKey === 'name') return a.name.localeCompare(b.name) * mult;
      if (listSortKey === 'price') return (getFolderItemCount(a) - getFolderItemCount(b)) * mult;
      const aVis = a.isPublicHidden ? 1 : 0;
      const bVis = b.isPublicHidden ? 1 : 0;
      return (aVis - bVis || a.name.localeCompare(b.name)) * mult;
    });
  }, [visibleFolders, listSortKey, listSortDir, getFolderItemCount]);

  const sortedListUnits = useMemo(() => {
    if (listSortKey === 'default') return visibleUnits;
    const mult = listSortDir === 'asc' ? 1 : -1;
    return [...visibleUnits].sort((a, b) => {
      if (listSortKey === 'name') {
        return a.unitNumber.localeCompare(b.unitNumber, undefined, { numeric: true }) * mult;
      }
      if (listSortKey === 'price') {
        return ((a.totalAgreementValue || 0) - (b.totalAgreementValue || 0)) * mult;
      }
      return (a.status.localeCompare(b.status) || a.unitNumber.localeCompare(b.unitNumber)) * mult;
    });
  }, [visibleUnits, listSortKey, listSortDir]);

  const sortedListProperties = useMemo(() => {
    if (listSortKey === 'default') return visibleProperties;
    const mult = listSortDir === 'asc' ? 1 : -1;
    return [...visibleProperties].sort((a, b) => {
      if (listSortKey === 'name') return a.title.localeCompare(b.title) * mult;
      if (listSortKey === 'price') return ((a.price || 0) - (b.price || 0)) * mult;
      return (a.status.localeCompare(b.status) || a.title.localeCompare(b.title)) * mult;
    });
  }, [visibleProperties, listSortKey, listSortDir]);

  const totalVisibleCount = visibleFolders.length + visibleUnits.length + visibleProperties.length;

  const windowTitle = activeFolder
    ? activeFolder.name
    : flatMode || isCrossFolderItemFilter
      ? scope === 'developer'
        ? 'All Units'
        : 'All Inventory'
      : scope === 'developer'
        ? 'Projects & Units'
        : 'Mandates & Properties';

  // Selection status check for bulk hide/show label
  const anySelectedVisible = useMemo(() => {
    for (const id of selectedFolderIds) {
      if (dirMap[id] && !dirMap[id].isPublicHidden) return true;
    }
    for (const id of selectedUnitIds) {
      if (unitMap[id] && !unitMap[id].isPublicHidden) return true;
    }
    for (const id of selectedPropertyIds) {
      if (propertyMap[id] && !propertyMap[id].isPublicHidden) return true;
    }
    return false;
  }, [selectedFolderIds, selectedUnitIds, selectedPropertyIds, dirMap, unitMap, propertyMap]);

  const matchedLeadsForSelection = useMemo(() => {
    if (scope !== 'broker' || !inspectorSelection || inspectorSelection.kind === 'folder') {
      return [];
    }
    const targetPrice =
      inspectorSelection.kind === 'unit'
        ? inspectorSelection.unit.totalAgreementValue
        : inspectorSelection.property.price;
    if (!targetPrice || targetPrice <= 0) return [];
    const active = leads.filter((l) => !['Lost', 'Booked'].includes(l.stage));
    const ratingScore = (r?: string) => (r === 'Hot' ? 3 : r === 'Warm' ? 2 : 1);
    return active
      .filter((l) => {
        const bMin = l.budgetMin || 0;
        const bMax = l.budgetMax || targetPrice * 2;
        return targetPrice >= bMin * 0.7 && targetPrice <= bMax * 1.25;
      })
      .sort((a, b) => ratingScore(b.rating) - ratingScore(a.rating) || (b.score || 0) - (a.score || 0))
      .slice(0, 5);
  }, [scope, inspectorSelection, leads]);

  const activeBrokerDrawerMode =
    scope !== 'broker'
      ? null
      : createDealTarget
        ? 'create_deal'
        : bookVisitTarget
          ? 'book_visit'
          : itemModalOpen
            ? 'item'
            : bulkMandateTarget
              ? 'bulk'
              : mandateModalOpen
                ? 'mandate'
                : folderModalOpen
                  ? 'folder'
                  : holdStatusUnit
                    ? 'hold'
                    : moveModalOpen
                      ? 'move'
                      : inspectorOpen && inspectorSelection
                        ? 'preview'
                        : null;

  const isBrokerDrawerOpen = Boolean(activeBrokerDrawerMode);

  const brokerPanelKey = !activeBrokerDrawerMode
    ? null
    : activeBrokerDrawerMode === 'create_deal'
      ? `deal-${createDealTarget?.unit?._id || createDealTarget?.property?._id || 'new'}`
      : activeBrokerDrawerMode === 'book_visit'
        ? `visit-${bookVisitTarget?.targetTitle || 'new'}`
        : activeBrokerDrawerMode === 'item'
          ? `item-${itemModalKind}-${editingUnit?._id || editingProperty?._id || 'new'}`
          : activeBrokerDrawerMode === 'bulk'
            ? `bulk-${bulkMandateTarget?._id || 'mandate'}`
            : activeBrokerDrawerMode === 'mandate'
              ? 'mandate-new'
              : activeBrokerDrawerMode === 'folder'
                ? `folder-${editingFolder?._id || 'new'}`
                : activeBrokerDrawerMode === 'hold'
                  ? `hold-${holdStatusUnit?._id || 'unit'}`
                  : activeBrokerDrawerMode === 'move'
                    ? 'move-selection'
                    : `preview-${inspectorKey || 'none'}`;

  const closeBrokerDrawer = useCallback(() => {
    setCreateDealTarget(null);
    setBookVisitTarget(null);
    setItemModalOpen(false);
    setEditingUnit(null);
    setEditingProperty(null);
    setBulkMandateTarget(null);
    setMandateModalOpen(false);
    setFolderModalOpen(false);
    setEditingFolder(null);
    setHoldStatusUnit(null);
    setMoveModalOpen(false);
    setInspectorOpen(false);
  }, []);

  const filterController = useBrokerFilterController(
    'broker_properties_left_rail_open',
    true,
    scope === 'broker' ? isBrokerDrawerOpen : false
  );
  const [toolbarWidth, setToolbarWidth] = useState(0);
  const effectiveToolbarWidth =
    toolbarWidth > 0
      ? toolbarWidth
      : Math.max(
          320,
          filterController.canvasWidth -
            (filterController.isInlineDocked ? 264 : 0) -
            (isBrokerDrawerOpen ? 360 : 0)
        );
  const isOverflowMenuCompact = effectiveToolbarWidth < 680 || filterController.isToolbarCompact;
  const isModeControlCompact = effectiveToolbarWidth < 880 || filterController.isToolbarCompact;
  const isFilterToggleCompact = effectiveToolbarWidth < (isBrokerDrawerOpen ? 760 : 720);
  const isPrimaryButtonCompact = effectiveToolbarWidth < (isBrokerDrawerOpen ? 740 : 680);

  const handleCloseBrokerFilterDrawer = useCallback(() => {
    if (filterController.mode === 'docked') {
      filterController.toggleFilters();
    } else {
      filterController.closeOverlay();
    }
  }, [filterController]);

  const toggleBrokerRightPanel = useCallback(
    (panel: 'item' | 'mandate' | 'folder' | 'bulk') => {
      if (panel === 'item') {
        if (activeBrokerDrawerMode === 'item' && !editingUnit && !editingProperty) {
          closeBrokerDrawer();
          return;
        }
        closeBrokerDrawer();
        setEditingUnit(null);
        setEditingProperty(null);
        setItemModalKind(activeMandate ? 'unit' : 'property');
        setItemModalOpen(true);
        return;
      }
      if (panel === 'mandate') {
        if (activeBrokerDrawerMode === 'mandate') {
          closeBrokerDrawer();
          return;
        }
        closeBrokerDrawer();
        setMandateModalOpen(true);
        return;
      }
      if (panel === 'folder') {
        if (activeBrokerDrawerMode === 'folder' && !editingFolder) {
          closeBrokerDrawer();
          return;
        }
        closeBrokerDrawer();
        setEditingFolder(null);
        setFolderModalOpen(true);
        return;
      }
      if (panel === 'bulk' && activeMandate) {
        if (activeBrokerDrawerMode === 'bulk') {
          closeBrokerDrawer();
          return;
        }
        closeBrokerDrawer();
        setBulkMandateTarget(activeMandate);
      }
    },
    [
      activeBrokerDrawerMode,
      editingUnit,
      editingProperty,
      editingFolder,
      activeMandate,
      closeBrokerDrawer,
    ]
  );

  const renderBreadcrumbsNav = () => (
    <nav className="flex flex-wrap items-center gap-1 text-xs min-w-0">
      <button
        type="button"
        onClick={() => navigateToFolder(null)}
        onDragOver={(e) => {
          if (!isValidDropTarget(null)) return;
          e.preventDefault();
          setDropTargetFolderId(null);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setDropTargetFolderId((prev) => (prev === null ? undefined : prev));
          }
        }}
        onDrop={(e) => void handleDropOnFolder(e, null)}
        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-medium transition-colors cursor-pointer ${
          dropTargetFolderId === null
            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/40'
            : currentFolderId === null && !flatMode
              ? 'text-slate-900 dark:text-zinc-100 bg-white dark:bg-zinc-800 shadow-xs'
              : 'text-slate-500 dark:text-zinc-400 hover:bg-white/70 dark:hover:bg-white/10'
        }`}
      >
        <Home className="w-3.5 h-3.5" />
        <span>{scope === 'developer' ? 'All Projects' : 'All Properties'}</span>
      </button>

      {flatMode ? (
        <>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-600" />
          <span className="px-2 py-1 rounded-md font-medium text-slate-900 dark:text-zinc-100 bg-white dark:bg-zinc-800">
            {scope === 'developer' ? 'All Units' : 'All Inventory'}
          </span>
        </>
      ) : (
        breadcrumbs.map((crumb, idx) => {
          const isLast = idx === breadcrumbs.length - 1;
          const isDropOver = dropTargetFolderId === crumb._id;
          return (
            <React.Fragment key={crumb._id}>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-600 shrink-0" />
              <button
                type="button"
                onClick={() => navigateToFolder(crumb._id)}
                onDragOver={(e) => {
                  if (!isValidDropTarget(crumb._id)) return;
                  e.preventDefault();
                  setDropTargetFolderId(crumb._id);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                    setDropTargetFolderId((prev) => (prev === crumb._id ? undefined : prev));
                  }
                }}
                onDrop={(e) => void handleDropOnFolder(e, crumb._id)}
                className={`px-2 py-1 rounded-md font-medium truncate max-w-[180px] transition-colors cursor-pointer ${
                  isDropOver
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/40'
                    : isLast
                      ? 'text-slate-900 dark:text-zinc-100 bg-white dark:bg-zinc-800 shadow-xs'
                      : 'text-slate-500 dark:text-zinc-400 hover:bg-white/70 dark:hover:bg-white/10'
                }`}
              >
                {crumb.name}
              </button>
            </React.Fragment>
          );
        })
      )}
    </nav>
  );

  const renderSortIcon = (key: Exclude<ListSortKey, 'default'>) => {
    if (listSortKey !== key) return <ArrowUpDown className="w-3 h-3 opacity-50" />;
    return listSortDir === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />;
  };

  const renderStackingElevation = () => (
    <div className="space-y-5" onClick={(e) => e.stopPropagation()}>
      {visibleUnits.length === 0 ? (
        <ReEmptyState
          icon={<Columns className="w-7 h-7 text-slate-400" />}
          title="No units inside this level"
          description="Open a project or tower folder, or switch to All Inventory to view the building stacking grid"
          action={
            <button
              type="button"
              onClick={() => setFlatMode(true)}
              className={RE_BTN_SECONDARY}
            >
              {scope === 'developer' ? 'Show All Units' : 'Show All Inventory'}
            </button>
          }
        />
      ) : (
        stackingGroups.map((group) => (
          <div
            key={group.tower}
            className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/70 dark:bg-zinc-950/40 p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                {group.tower}
              </h3>
              <span className="text-xs text-slate-500 dark:text-zinc-400 tabular-nums">
                {group.floors.reduce((sum, f) => sum + f.units.length, 0)} units
              </span>
            </div>
            <div className="space-y-2">
              {group.floors.map((fl) => (
                <div
                  key={`${group.tower}-${fl.floor}`}
                  className="flex flex-col sm:flex-row sm:items-center gap-2.5 py-1.5"
                >
                  <div className="w-20 shrink-0 text-xs font-medium text-slate-500 dark:text-zinc-400 tabular-nums">
                    Floor {fl.floor}
                  </div>
                  <div className="flex-1 grid grid-cols-1 @[340px]:grid-cols-2 @[580px]:grid-cols-3 @[840px]:grid-cols-4 @[1100px]:grid-cols-5 gap-2.5 auto-rows-fr">
                    {fl.units.map((unit) => {
                      const key = `unit:${unit._id}`;
                      const isSelected = selectedKeys.includes(key);
                      const linkedDeal = getDealForUnit(unit);
                      const holdMinsLeft = getHoldMinsLeft(unit);
                      return (
                        <div
                          key={unit._id}
                          role="button"
                          tabIndex={0}
                          draggable
                          onDragStart={(e) => handleDragStart(e, key)}
                          onDragEnd={handleDragEnd}
                          onClick={(e) => handleSelectKey(e, key)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setCostSheetUnit(unit);
                            }
                          }}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            setCostSheetUnit(unit);
                          }}
                          onContextMenu={(e) => handleContextMenu(e, key)}
                          className={`h-full min-h-[112px] w-full flex flex-col justify-between text-left p-2.5 rounded-xl border transition-colors cursor-pointer select-none ${getStackingCardSurfaceClass(
                            unit.status,
                            isActiveDeal(linkedDeal),
                            isSelected
                          )}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-900 dark:text-zinc-100 tabular-nums">
                              {unit.unitNumber}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded-md border text-[11.5px] font-medium shrink-0 ${getStatusAccentClass(unit.status)}`}
                            >
                              {unit.status}
                            </span>
                          </div>
                          <div className="mt-1 text-[11.5px] text-slate-600 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                            {unit.unitType} /{' '}
                            {formatAreaMetric(
                              unit.carpetAreaSqFt,
                              unit.areaUnit,
                              unit.landAreaValue
                            )}
                          </div>
                          <div className="mt-1 flex items-center justify-between gap-2 text-xs font-semibold text-slate-800 dark:text-zinc-200 tabular-nums">
                            <span>{formatCompactMoney(unit.totalAgreementValue, unit.currency)}</span>
                            {unit.isOcReceived && (
                              <span className="text-[11.5px] font-medium text-emerald-700 dark:text-emerald-300">
                                OC
                              </span>
                            )}
                          </div>
                          <div className="mt-1.5 min-h-[16px] flex items-center text-[11.5px] tabular-nums">
                            {holdMinsLeft !== null ? (
                              <div className="flex items-center gap-1 font-medium text-amber-700 dark:text-amber-300 whitespace-normal break-words leading-snug">
                                <Clock className="w-3 h-3 shrink-0" />
                                <span>
                                  {holdMinsLeft}m · {unit.heldByBuyerName || 'On Hold'}
                                </span>
                              </div>
                            ) : linkedDeal ? (
                              <span className="font-medium text-indigo-700 dark:text-indigo-300 whitespace-normal break-words leading-snug">
                                {linkedDeal.stage} · {linkedDeal.clientName}
                              </span>
                            ) : unit.heldByBuyerName ? (
                              <span className="text-slate-600 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                                {unit.heldByBuyerName}
                              </span>
                            ) : (
                              <span className="text-slate-400 dark:text-zinc-500 whitespace-normal break-words leading-snug">
                                {unit.facing ? `${unit.facing} Facing` : 'Ready'}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );

  const renderFolderCard = (dir: RealEstateDirectory) => {
    const key = `dir:${dir._id}`;
    const isSelected = selectedKeys.includes(key);
    const isDropOver = dropTargetFolderId === dir._id;
    const cat = normalizeCategory(dir.category);
    const proj =
      (dir.projectId && projectMap[dir.projectId]) ||
      (dir.projectCode && projectMap[dir.projectCode]) ||
      undefined;
    const mandate =
      (dir.projectId && mandateByProjectId[dir.projectId]) ||
      (dir.projectCode && mandateByProjectId[dir.projectCode]) ||
      undefined;
    const count = getFolderItemCount(dir);
    const fb = getFolderBreakdown(dir);

    return (
      <div
        key={dir._id}
        draggable
        onDragStart={(e) => handleDragStart(e, key)}
        onDragEnd={handleDragEnd}
        onDragOver={(e) => {
          if (!isValidDropTarget(dir._id)) return;
          e.preventDefault();
          setDropTargetFolderId(dir._id);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setDropTargetFolderId((prev) => (prev === dir._id ? undefined : prev));
          }
        }}
        onDrop={(e) => void handleDropOnFolder(e, dir._id)}
        onClick={(e) => handleSelectKey(e, key)}
        onDoubleClick={(e) => {
          e.stopPropagation();
          navigateToFolder(dir._id);
        }}
        onContextMenu={(e) => handleContextMenu(e, key)}
        className={`group h-full rounded-xl border p-3.5 transition-colors cursor-pointer select-none flex flex-col justify-between gap-3 ${
          isDropOver
            ? 'border-emerald-500 bg-emerald-500/12 ring-2 ring-emerald-500/40'
            : isSelected
              ? 'border-emerald-500 bg-emerald-500/8 ring-2 ring-emerald-500/35'
              : 'border-slate-200/80 dark:border-white/10 bg-white dark:bg-zinc-900/90 hover:border-slate-300 dark:hover:border-white/20'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className={`p-2.5 rounded-xl border ${getCategoryAccentBg(cat)}`}>
            {renderCategoryIcon(cat, dir.kind, 'w-5 h-5')}
          </div>
          <div
            className={`flex items-center gap-0.5 transition-opacity ${
              isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => openPreviewForKey(key)}
              aria-label="Preview Details"
              data-tahoe-tooltip="Quick View"
              className="p-1.5 rounded-lg text-slate-500 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
            >
              <ListChecks className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShareDirectory(dir)}
              aria-label="Share Folder Link"
              data-tahoe-tooltip="Share Link"
              className="p-1.5 rounded-lg text-slate-500 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleEditKey(key)}
              aria-label={dir.kind === 'project_root' ? 'Edit Project' : 'Rename / Settings'}
              data-tahoe-tooltip={dir.kind === 'project_root' ? 'Edit Project' : 'Rename / Settings'}
              className="p-1.5 rounded-lg text-slate-500 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                void handleToggleVisibility({
                  folderIds: [dir._id],
                  isPublicHidden: !dir.isPublicHidden
                })
              }
              aria-label={dir.isPublicHidden ? 'Show in Public' : 'Hide from Public'}
              data-tahoe-tooltip={dir.isPublicHidden ? 'Show in Public' : 'Hide from Public'}
              className="p-1.5 rounded-lg text-slate-500 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
            >
              {dir.isPublicHidden ? (
                <EyeOff className="w-3.5 h-3.5 text-amber-500" />
              ) : (
                <Eye className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={(e) => requestDeleteFolder(dir, e)}
              aria-label={dir.kind === 'project_root' ? 'Delete Project' : 'Delete Folder'}
              data-tahoe-tooltip={dir.kind === 'project_root' ? 'Delete Project' : 'Delete Folder'}
              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div>
          <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
            {dir.name}
          </div>
          <div className="mt-1 flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-zinc-400">
            <span className="whitespace-normal break-words leading-snug">
              {mandate
                ? `${mandate.mandateType} · ${mandate.commissionSlabPct}% Slab`
                : getFolderKindLabel(dir)}
              {proj?.city ? ` / ${proj.city}` : ''}
            </span>
            <span className="tabular-nums shrink-0">{count} items</span>
          </div>
          {fb.total > 0 && (
            <div className="mt-2 pt-2 border-t border-slate-100 dark:border-white/[0.06] flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px] tabular-nums">
              <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                {fb.available} Avail
              </span>
              {fb.held > 0 && (
                <span className="text-amber-700 dark:text-amber-400 font-medium">
                  {fb.held} Held
                </span>
              )}
              {fb.inDeal > 0 && (
                <span className="text-sky-700 dark:text-sky-400 font-medium">
                  {fb.inDeal} In Deal
                </span>
              )}
              {fb.booked > 0 && (
                <span className="text-indigo-700 dark:text-indigo-400 font-medium">
                  {fb.booked} Booked
                </span>
              )}
              {fb.sold > 0 && (
                <span className="text-slate-700 dark:text-zinc-300 font-medium">
                  {fb.sold} Sold
                </span>
              )}
            </div>
          )}
        </div>

        {(dir.isPublicHidden || dir.sharePolicy?.isEnabled) && (
          <div className="pt-2 border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-between gap-2 text-[11.5px]">
            {dir.isPublicHidden ? (
              <span className="inline-flex items-center gap-1 text-slate-600 dark:text-zinc-400">
                <EyeOff className="w-3 h-3" /> Hidden from Public
              </span>
            ) : (
              <span className="text-emerald-700 dark:text-emerald-300 font-medium">
                Shareable Link Ready
              </span>
            )}
            <span className="text-slate-500 dark:text-zinc-400">Double-click</span>
          </div>
        )}
      </div>
    );
  };

  const renderUnitCard = (unit: RealEstateUnit) => {
    const key = `unit:${unit._id}`;
    const isSelected = selectedKeys.includes(key);
    const cat = getUnitCategory(unit);
    const linkedDeal = getDealForUnit(unit);
    const holdMinsLeft = getHoldMinsLeft(unit);
    return (
      <div
        key={unit._id}
        draggable
        onDragStart={(e) => handleDragStart(e, key)}
        onDragEnd={handleDragEnd}
        onClick={(e) => handleSelectKey(e, key)}
        onDoubleClick={(e) => {
          e.stopPropagation();
          setCostSheetUnit(unit);
        }}
        onContextMenu={(e) => handleContextMenu(e, key)}
        className={`group h-full rounded-xl border p-3.5 transition-colors cursor-pointer select-none flex flex-col justify-between gap-2.5 ${
          isSelected
            ? 'border-emerald-500 bg-emerald-500/8 ring-2 ring-emerald-500/35'
            : 'border-slate-200/80 dark:border-white/10 bg-white dark:bg-zinc-900/90 hover:border-slate-300 dark:hover:border-white/20'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-[110px] flex-1">
            <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100 tabular-nums">
              {unit.unitNumber}
            </div>
            <div className="text-[11.5px] text-slate-600 dark:text-zinc-400 whitespace-normal break-words leading-snug">
              {unit.tower} / Floor {unit.floor}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1 shrink-0">
            {isActiveDeal(linkedDeal) && (
              <span className="px-1.5 py-0.5 rounded-md border border-sky-500/25 bg-sky-500/10 text-[11.5px] font-medium text-sky-700 dark:text-sky-300">
                In Deal
              </span>
            )}
            <span
              className={`px-2 py-0.5 rounded-md border text-[11.5px] font-medium ${getStatusAccentClass(unit.status)}`}
            >
              {unit.status}
            </span>
          </div>
        </div>

        <div className="space-y-1 text-xs text-slate-600 dark:text-zinc-300">
          <div className="font-medium whitespace-normal break-words leading-snug">
            {unit.unitType} /{' '}
            {formatAreaMetric(
              unit.carpetAreaSqFt,
              unit.areaUnit,
              unit.landAreaValue
            )}
          </div>
          <div className="text-[11.5px] text-slate-600 dark:text-zinc-400 whitespace-normal break-words leading-snug">
            {cat === 'Agricultural'
              ? `Survey ${unit.surveyNumber || 'Pending'} / ${unit.naStatus || 'Agricultural'}`
              : cat === 'Corporate'
                ? unit.camPerSqFt
                  ? `CAM Rs.${unit.camPerSqFt}/Sq.Ft`
                  : unit.facing
                : `${unit.facing} Facing`}
          </div>
          {holdMinsLeft !== null ? (
            <div className="flex items-center gap-1 text-[11.5px] font-medium text-amber-700 dark:text-amber-300 truncate tabular-nums">
              <Clock className="w-3 h-3 shrink-0" />
              <span className="truncate">
                {holdMinsLeft}m hold · {unit.heldByBuyerName || 'Pending Buyer'}
              </span>
            </div>
          ) : linkedDeal ? (
            <div className="text-[11.5px] font-medium text-indigo-700 dark:text-indigo-300 whitespace-normal break-words leading-snug">
              {linkedDeal.dealNumber} · {linkedDeal.stage} · {linkedDeal.clientName}
            </div>
          ) : unit.heldByBuyerName ? (
            <div className="text-[11.5px] text-slate-700 dark:text-zinc-300 whitespace-normal break-words leading-snug">
              {unit.status === 'Sold' ? 'Sold to' : 'Buyer'}: {unit.heldByBuyerName}
            </div>
          ) : null}
        </div>

        <div className="pt-2 border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-between gap-2">
          <span className="text-sm font-semibold text-slate-900 dark:text-zinc-100 tabular-nums">
            {formatCompactMoney(unit.totalAgreementValue, unit.currency)}
          </span>
          <div
            className="flex items-center gap-1"
            onClick={(e) => e.stopPropagation()}
          >
            {unit.isPublicHidden && (
              <EyeOff
                className="w-3.5 h-3.5 text-slate-400"
                aria-label="Hidden from public"
              />
            )}
            {typeof unit.vastu?.complianceScore === 'number' && (
              <a
                href={`/${scope === 'broker' ? 'broker' : 'developer'}/vastu?mode=analysis&unitId=${encodeURIComponent(unit._id)}`}
                aria-label="Open Vastu Audit"
                data-tahoe-tooltip="Open Vastu Audit"
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-amber-500/25 text-[11.5px] font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-500/10 tabular-nums"
              >
                <Compass className="w-3 h-3" />
                {unit.vastu.complianceScore}%
              </a>
            )}
            <button
              type="button"
              onClick={() => setCostSheetUnit(unit)}
              aria-label="Cost Sheet"
              data-tahoe-tooltip="Cost Sheet"
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-white/10 cursor-pointer"
            >
              <Calculator className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleEditKey(key)}
              aria-label="Edit Unit"
              data-tahoe-tooltip="Edit Unit"
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-white/10 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={(e) => requestDeleteUnit(unit, e)}
              aria-label="Delete Unit"
              data-tahoe-tooltip="Delete Unit"
              className="p-1.5 rounded-lg text-rose-500/80 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  const renderPropertyCard = (prop: RealEstateProperty) => {
    const key = `prop:${prop._id}`;
    const isSelected = selectedKeys.includes(key);
    const cat = getPropertyCategory(prop);
    const isCoBroke = prop.inventoryCategory === 'Co-Broking Network';
    const isUnmasked = Boolean(unmaskedProperties[prop._id]);
    const linkedDeal = getDealForProperty(prop);

    return (
      <div
        key={prop._id}
        draggable
        onDragStart={(e) => handleDragStart(e, key)}
        onDragEnd={handleDragEnd}
        onClick={(e) => handleSelectKey(e, key)}
        onDoubleClick={(e) => {
          e.stopPropagation();
          setEditingUnit(null);
          setEditingProperty(prop);
          setItemModalOpen(true);
        }}
        onContextMenu={(e) => handleContextMenu(e, key)}
        className={`group h-full rounded-xl border overflow-hidden transition-colors cursor-pointer select-none flex flex-col justify-between ${
          isSelected
            ? 'border-emerald-500 bg-emerald-500/8 ring-2 ring-emerald-500/35'
            : 'border-slate-200/80 dark:border-white/10 bg-white dark:bg-zinc-900/90 hover:border-slate-300 dark:hover:border-white/20'
        }`}
      >
        <div className="relative h-28 bg-slate-100 dark:bg-zinc-800 overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={prop.images?.[0] || FALLBACK_PROPERTY_IMG}
            alt={prop.title}
            className="w-full h-full object-cover"
          />
          <div className="absolute top-2 right-2 flex items-center gap-1">
            {isActiveDeal(linkedDeal) && (
              <span className="px-2 py-0.5 rounded-md border border-sky-500/30 bg-white/92 dark:bg-zinc-900/92 backdrop-blur-sm text-[11.5px] font-medium text-sky-700 dark:text-sky-300">
                In Deal
              </span>
            )}
            <span
              className={`px-2 py-0.5 rounded-md border text-[11.5px] font-medium bg-white/92 dark:bg-zinc-900/92 backdrop-blur-sm ${getStatusAccentClass(prop.status)}`}
            >
              {prop.status}
            </span>
          </div>
        </div>

        <div className="p-3.5 space-y-2 flex-1 flex flex-col justify-between">
          <div>
            <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
              {prop.title}
            </div>
            <div className="text-[11.5px] text-slate-600 dark:text-zinc-400 whitespace-normal break-words leading-snug">
              {prop.inventoryCategory ? `${prop.inventoryCategory} · ` : ''}
              {prop.community}, {prop.city}
            </div>
            <div className="mt-1.5 text-xs text-slate-600 dark:text-zinc-300 whitespace-normal break-words leading-snug">
              {cat === 'Agricultural'
                ? `Survey ${prop.surveyNumber || 'Pending'} / ${formatAreaMetric(
                    prop.carpetAreaSqFt ?? prop.builtUpAreaSqFt,
                    prop.areaUnit,
                    prop.landAreaValue
                  )}`
                : `${prop.propertyType} / ${formatAreaMetric(
                    prop.carpetAreaSqFt ?? prop.builtUpAreaSqFt,
                    prop.areaUnit,
                    prop.landAreaValue
                  )}`}
            </div>
            {linkedDeal && (
              <div className="mt-1 text-[11.5px] font-medium text-indigo-700 dark:text-indigo-300 truncate">
                {linkedDeal.dealNumber} · {linkedDeal.stage} · {linkedDeal.clientName}
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-slate-900 dark:text-zinc-100 tabular-nums">
              {formatCompactMoney(prop.price, prop.currency)}
            </span>
            <div
              className="flex items-center gap-1"
              onClick={(e) => e.stopPropagation()}
            >
              {prop.isPublicHidden && (
                <EyeOff
                  className="w-3.5 h-3.5 text-slate-400"
                  aria-label="Hidden from public"
                />
              )}
              {isCoBroke && (
                <button
                  type="button"
                  onClick={() =>
                    setUnmaskedProperties((prev) => ({
                      ...prev,
                      [prop._id]: !prev[prop._id]
                    }))
                  }
                  aria-label={
                    isUnmasked
                      ? 'Hide Owner Contact'
                      : 'Reveal Co-Broking Owner Contact'
                  }
                  data-tahoe-tooltip={
                    isUnmasked
                      ? 'Hide Owner Contact'
                      : 'Reveal Co-Broking Owner Contact'
                  }
                  className="p-1.5 rounded-lg text-amber-600 dark:text-amber-300 hover:bg-amber-500/10 cursor-pointer"
                >
                  {isUnmasked ? (
                    <Unlock className="w-3.5 h-3.5" />
                  ) : (
                    <Lock className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
              {onOpenBrochure && (
                <button
                  type="button"
                  onClick={() => onOpenBrochure(prop)}
                  aria-label="Auto-Branded Brochure"
                  data-tahoe-tooltip="Auto-Branded Brochure"
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-white/10 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => handleEditKey(key)}
                aria-label="Edit Property"
                data-tahoe-tooltip="Edit Property"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-white/10 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={(e) => requestDeleteProperty(prop, e)}
                aria-label="Delete Property"
                data-tahoe-tooltip="Delete Property"
                className="p-1.5 rounded-lg text-rose-500/80 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const brokerModeOptions = useMemo<Array<{ value: BrokerPropertiesMode; label: string }>>(
    () => [
      { value: 'folders', label: 'Folders' },
      { value: 'all', label: 'All Stock' },
      { value: 'matchmaker', label: 'Matchmaker' },
      { value: 'cobroking', label: 'Co-Broking' },
      { value: 'import_queue', label: 'Import Queue' },
    ],
    []
  );

  const handleBrokerModeChange = (next: BrokerPropertiesMode) => {
    if (next === 'matchmaker' || next === 'cobroking' || next === 'import_queue') {
      setBrokerExtraMode(next);
      return;
    }
    setBrokerExtraMode(null);
    if (next === 'folders') {
      setFlatMode(false);
      handleResetAllFilters();
      if (layoutMode === 'stacking') setLayoutMode('icons');
    } else {
      setFlatMode(true);
    }
  };

  if (scope === 'broker' && brokerExtraMode !== null) {
    return (
      <>
        <ReToastBanner toast={toast} onClose={clearToast} />
        <BrokerPropertiesIntelligenceWorkspace
          mode={brokerExtraMode}
          modeOptions={brokerModeOptions}
          onChangeMode={handleBrokerModeChange}
          showKpiWidgets={Boolean(showKpiWidgets)}
          onInventoryMutated={() => void fetchExplorerData()}
          onNotify={showToast}
        />
      </>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div
        className={
          scope === 'broker'
            ? 'animate-in fade-in duration-200 lg:flex-1 lg:h-full lg:min-h-0 lg:flex lg:flex-col lg:overflow-hidden @container'
            : 'space-y-4'
        }
      >
        {scope === 'broker' && (
          <BrokerKpiStrip visible={showKpiWidgets} columns={4}>
            <BrokerKpiCard
              label="Portfolio Inventory"
              value={portfolioKpiStats.total}
              subtext={`${portfolioKpiStats.mandateCount} mandates · ${portfolioKpiStats.directCount} direct listings`}
              icon={<Building2 className="w-4 h-4 text-slate-600 dark:text-zinc-300" />}
              onClick={() => {
                setStatusFilter('all');
                setFlatMode(true);
              }}
            />
            <BrokerKpiCard
              label="Available Now"
              value={portfolioKpiStats.available}
              subtext={`${portfolioKpiStats.ocReady} OC ready · ${formatCompactMoney(portfolioKpiStats.availableValue)}`}
              subtextClassName="text-emerald-700 dark:text-emerald-400"
              icon={<Building2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
              onClick={() =>
                setStatusFilter((prev) => (prev === 'available' ? 'all' : 'available'))
              }
              isActive={statusFilter === 'available'}
            />
            <BrokerKpiCard
              label="Held / Reserved"
              value={portfolioKpiStats.held}
              subtext="Active buyer hold locks · Tap to filter"
              subtextClassName="text-amber-700 dark:text-amber-400"
              icon={<Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />}
              onClick={() => setStatusFilter((prev) => (prev === 'held' ? 'all' : 'held'))}
              isActive={statusFilter === 'held'}
            />
            <BrokerKpiCard
              label="Deals & Bookings"
              value={portfolioKpiStats.inDeal + portfolioKpiStats.booked}
              subtext={`${portfolioKpiStats.inDeal} in active deal · ${portfolioKpiStats.booked} booked`}
              subtextClassName="text-sky-700 dark:text-sky-400"
              icon={<FileCheck className="w-4 h-4 text-sky-600 dark:text-sky-400" />}
              onClick={() =>
                setStatusFilter((prev) => (prev === 'in_deal' ? 'all' : 'in_deal'))
              }
              isActive={statusFilter === 'in_deal'}
            />
          </BrokerKpiStrip>
        )}

        {/* Tri-Pane Split Workspace (Left Adaptive Filters + Center Finder + Right Drawer) */}
        <div
          className={
            scope === 'broker'
              ? 'relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-hidden w-full min-w-0'
              : ''
          }
        >
          {scope === 'broker' && (
            <BrokerAdaptiveFilterDrawer
              mode={filterController.mode}
              isDockedOpen={filterController.isDockedOpen}
              isOverlayOpen={filterController.isOverlayOpen}
              onCloseOverlay={filterController.closeOverlay}
              ariaLabel="Property Filters and Search"
            >
              <BrokerPropertiesFilterPanel
                mode={filterController.mode}
                onCloseDrawer={handleCloseBrokerFilterDrawer}
                statusFilter={statusFilter}
                onStatusChange={setStatusFilter}
                sourceSegment={sourceSegment}
                onSourceSegmentChange={setSourceSegment}
                categoryFilter={categoryFilter}
                onCategoryChange={setCategoryFilter}
                configFilter={configFilter}
                onConfigChange={setConfigFilter}
                budgetFilter={budgetFilter}
                onBudgetChange={setBudgetFilter}
                minSqFt={minSqFt}
                maxSqFt={maxSqFt}
                onSqFtRangeChange={(nextMin, nextMax) => {
                  setMinSqFt(nextMin);
                  setMaxSqFt(nextMax);
                }}
                ocOnly={ocOnly}
                onToggleOcOnly={() => setOcOnly((v) => !v)}
                activeFilterCount={activeFilterCount}
                onResetAll={handleResetAllFilters}
                statusBreakdown={segmentBreakdown}
                segmentCounts={filterContextMetrics.segmentCounts}
                categoryCounts={filterContextMetrics.categoryCounts}
                ocReadyCount={filterContextMetrics.ocReadyCount}
              />
            </BrokerAdaptiveFilterDrawer>
          )}

          {/* Center Main Workspace Column */}
          <div
            className={
              scope === 'broker'
                ? 'flex-1 min-w-0 w-full @container space-y-3 sm:space-y-4 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden lg:gap-3'
                : 'rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-zinc-900/75 backdrop-blur-xl shadow-sm overflow-hidden'
            }
          >
            {scope === 'broker' ? (
              <BrokerToolbarBar
                compact={isModeControlCompact}
                compactThreshold={880}
                nowrap
                onWidthChange={setToolbarWidth}
                className="shrink-0"
              >
                <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
                  {!filterController.isInlineDocked && (
                    <BrokerFiltersToggleButton
                      isOpen={filterController.isFilterVisible}
                      compact={isFilterToggleCompact}
                      onClick={filterController.toggleFilters}
                      activeCount={activeFilterCount}
                    />
                  )}

                  <BrokerSegmentedControl<BrokerPropertiesMode>
                    layoutId="broker-properties-browse-mode"
                    ariaLabel="Browse mode"
                    compact={isModeControlCompact}
                    equalWidth={false}
                    className="w-fit self-start shrink-0"
                    value={flatMode || isCrossFolderItemFilter ? 'all' : 'folders'}
                    onChange={handleBrokerModeChange}
                    options={brokerModeOptions}
                  />

                  <BrokerToolbarSearch
                    value={searchQuery}
                    onChange={setSearchQuery}
                    placeholder="Search units, deals, locations"
                    compact={filterController.isSearchCompact}
                    surface="toolbar"
                    enableSlashShortcut={false}
                    className="flex-1 min-w-[140px] @[520px]:min-w-[180px] @[760px]:min-w-[210px] max-w-[320px]"
                  />
                </div>

                {/* Trailing Edge: Overflow Menu (...) + Contextual Primary Add CTA */}
                <div className="flex items-center gap-2 shrink-0 ml-auto">
                  <BrokerToolbarOverflowMenu
                    alwaysMenu
                    compact={effectiveToolbarWidth < 560 || isOverflowMenuCompact}
                    items={[
                      {
                        id: 'quick-view',
                        label: activeBrokerDrawerMode === 'preview' ? 'Close Quick View' : 'Quick View',
                        tooltip: activeBrokerDrawerMode === 'preview' ? 'Close Quick View' : 'Quick View (Space)',
                        icon: <PanelRight className="w-4 h-4 shrink-0" />,
                        disabled: !inspectorKey && !activeFolder,
                        isActive: activeBrokerDrawerMode === 'preview',
                        onClick: () => {
                          if (activeBrokerDrawerMode === 'preview') {
                            closeBrokerDrawer();
                          } else if (inspectorKey) {
                            closeBrokerDrawer();
                            setInspectorOpen(true);
                          } else if (activeFolder) {
                            closeBrokerDrawer();
                            setInspectorKey(`dir:${activeFolder._id}`);
                            setInspectorOpen(true);
                          }
                        },
                      },
                      {
                        id: 'share-folder',
                        label: 'Share Folder Link',
                        icon: <Share2 className="w-4 h-4 shrink-0" />,
                        hidden: !activeFolder || flatMode,
                        onClick: () => {
                          if (activeFolder) setShareDirectory(activeFolder);
                        },
                      },
                      {
                        id: 'bulk-units',
                        label: 'Bulk Generate Units',
                        icon: <Layers className="w-4 h-4 shrink-0" />,
                        hidden: !activeMandate,
                        isActive: activeBrokerDrawerMode === 'bulk',
                        onClick: () => toggleBrokerRightPanel('bulk'),
                      },
                      {
                        id: 'parse-whatsapp',
                        label: 'Parse WhatsApp',
                        icon: <Sparkles className="w-4 h-4 shrink-0" />,
                        hidden: Boolean(activeMandate || !onOpenWhatsAppParser),
                        onClick: () => onOpenWhatsAppParser?.(),
                      },
                      {
                        id: 'new-folder',
                        label: 'New Folder',
                        icon: <FolderPlus className="w-4 h-4 shrink-0" />,
                        isActive: activeBrokerDrawerMode === 'folder' && !editingFolder,
                        onClick: () => toggleBrokerRightPanel('folder'),
                      },
                      {
                        id: 'new-mandate',
                        label: 'New Mandate',
                        icon: <Building2 className="w-4 h-4 shrink-0" />,
                        hidden: Boolean(activeMandate),
                        isActive: activeBrokerDrawerMode === 'mandate',
                        onClick: () => toggleBrokerRightPanel('mandate'),
                      },
                      {
                        id: 'vastu-studio',
                        label: 'Floor Plan & Vastu Studio',
                        icon: <Compass className="w-4 h-4 shrink-0 text-emerald-600" />,
                        onClick: () => {
                          window.location.href =
                            '/broker/vastu?returnTo=%2F%3Fvertical%3Dbroker_os%26tab%3Dbroker_os%26subtab%3Dproperties';
                        },
                      },
                    ]}
                  />

                  {!(activeBrokerDrawerMode === 'item' && !editingUnit && !editingProperty) && (
                    <BrokerToolbarPrimaryButton
                      icon={<Plus className="w-3.5 h-3.5" />}
                      label={activeMandate ? 'Add Unit' : 'Add Property'}
                      mobileLabel="Add"
                      compact={isPrimaryButtonCompact}
                      isActive={false}
                      tooltip={activeMandate ? 'Add Unit' : 'Add Property'}
                      onClick={() => toggleBrokerRightPanel('item')}
                    />
                  )}
                </div>
              </BrokerToolbarBar>
            ) : (
              <>
                {/* Top Toolbar Row (Developer OS) */}
                <div className="px-4 py-3 border-b border-slate-200/70 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
                  {/* Left: History Navigation & Active Folder Title */}
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="inline-flex items-center rounded-lg border border-slate-200/80 dark:border-white/10 bg-slate-50/90 dark:bg-zinc-950/60 p-0.5">
                      <button
                        type="button"
                        onClick={goBack}
                        disabled={!canGoBack}
                        aria-label="Back"
                        data-tahoe-tooltip="Back"
                        className="p-1.5 rounded-md text-slate-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-800 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={goForward}
                        disabled={!canGoForward}
                        aria-label="Forward"
                        data-tahoe-tooltip="Forward"
                        className="p-1.5 rounded-md text-slate-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-800 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100 truncate">
                          {windowTitle}
                        </h2>
                        <span className="text-xs text-slate-500 dark:text-zinc-400 tabular-nums">
                          {totalVisibleCount} items
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Mode Controls & Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center rounded-lg border border-slate-200/80 dark:border-white/10 bg-slate-100/80 dark:bg-zinc-950/60 p-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setFlatMode(false);
                          handleResetAllFilters();
                          if (layoutMode === 'stacking') setLayoutMode('icons');
                        }}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                          !flatMode && !isCrossFolderItemFilter
                            ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs'
                            : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
                        }`}
                      >
                        Folders
                      </button>
                      <button
                        type="button"
                        onClick={() => setFlatMode(true)}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                          flatMode || isCrossFolderItemFilter
                            ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs'
                            : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
                        }`}
                      >
                        All Units
                      </button>
                    </div>

                    <div className="inline-flex items-center rounded-lg border border-slate-200/80 dark:border-white/10 bg-slate-100/80 dark:bg-zinc-950/60 p-0.5">
                      <button
                        type="button"
                        onClick={() => setLayoutMode('icons')}
                        aria-label="Icons View"
                        data-tahoe-tooltip="Icons View"
                        className={`px-2 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${
                          layoutMode === 'icons'
                            ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs'
                            : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
                        }`}
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Icons</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setLayoutMode('list')}
                        aria-label="List View"
                        data-tahoe-tooltip="List View"
                        className={`px-2 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${
                          layoutMode === 'list'
                            ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs'
                            : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
                        }`}
                      >
                        <List className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">List</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setLayoutMode('stacking');
                          if (!currentFolderId) setFlatMode(true);
                        }}
                        aria-label="Stacking View"
                        data-tahoe-tooltip="Stacking View"
                        className={`px-2 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${
                          layoutMode === 'stacking'
                            ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs'
                            : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
                        }`}
                      >
                        <Columns className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Stacking</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={!inspectorKey && !activeFolder}
                      onClick={() => {
                        if (inspectorOpen) {
                          setInspectorOpen(false);
                        } else if (inspectorKey) {
                          setInspectorOpen(true);
                        } else if (activeFolder) {
                          setInspectorKey(`dir:${activeFolder._id}`);
                          setInspectorOpen(true);
                        }
                      }}
                      aria-label="Toggle Quick View Preview (Space)"
                      data-tahoe-tooltip="Quick View (Space)"
                      className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 disabled:pointer-events-none ${
                        inspectorOpen
                          ? 'border-slate-900 dark:border-white bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                          : 'border-slate-200/80 dark:border-white/10 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <PanelRight className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Preview</span>
                    </button>

                    {activeFolder && !flatMode && (
                      <button
                        type="button"
                        onClick={() => setShareDirectory(activeFolder)}
                        className={RE_BTN_SECONDARY}
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        Share Folder
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setFeasibilityOpen(true)}
                      className={RE_BTN_SECONDARY}
                    >
                      <Calculator className="w-3.5 h-3.5" />
                      Feasibility
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingFolder(null);
                        setFolderModalOpen(true);
                      }}
                      className={RE_BTN_SECONDARY}
                    >
                      <FolderPlus className="w-3.5 h-3.5" />
                      New Folder
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProject(null);
                        setProjectModalOpen(true);
                      }}
                      className={RE_BTN_SECONDARY}
                    >
                      <Building2 className="w-3.5 h-3.5" />
                      New Project
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingUnit(null);
                        setEditingProperty(null);
                        setItemModalKind('unit');
                        setItemModalOpen(true);
                      }}
                      className={RE_BTN_PRIMARY}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Unit
                    </button>
                  </div>
                </div>

                {/* Sub-Toolbar: Breadcrumbs, Category Filter & Search */}
                <div className="px-4 py-2.5 border-b border-slate-200/60 dark:border-white/[0.06] bg-slate-50/60 dark:bg-zinc-950/35 flex flex-wrap items-center justify-between gap-3">
                  {renderBreadcrumbsNav()}

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center rounded-lg border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-zinc-900/80 p-0.5">
                      {(['all', 'Residential', 'Corporate', 'Agricultural'] as const).map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setCategoryFilter(cat)}
                          className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                            categoryFilter === cat
                              ? 'bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                              : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
                          }`}
                        >
                          {cat === 'all' ? 'All Types' : cat}
                        </button>
                      ))}
                    </div>

                    <div className="relative w-56 sm:w-64">
                      <Search className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search folders, units, buyers..."
                        className="w-full pl-8 pr-7 py-1.5 rounded-lg border border-slate-200/90 dark:border-white/12 bg-white dark:bg-zinc-900 text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-emerald-500"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-zinc-300 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Status Segments & Attribute Filters (Developer OS) */}
                <div className="px-4 py-2 border-b border-slate-200/60 dark:border-white/[0.06] bg-slate-50/40 dark:bg-zinc-950/20 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-zinc-900/75 p-0.5 tabular-nums">
                    {(
                      [
                        { id: 'all', label: 'All', count: segmentBreakdown.total, activeCls: 'bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-900' },
                        { id: 'available', label: 'Available', count: segmentBreakdown.available, activeCls: 'bg-emerald-600 text-white' },
                        { id: 'held', label: 'Held / Reserved', count: segmentBreakdown.held, activeCls: 'bg-amber-600 text-white' },
                        { id: 'in_deal', label: 'In Deal', count: segmentBreakdown.inDeal, activeCls: 'bg-sky-600 text-white' },
                        { id: 'booked', label: 'Booked', count: segmentBreakdown.booked, activeCls: 'bg-indigo-600 text-white' },
                        { id: 'sold', label: 'Sold', count: segmentBreakdown.sold, activeCls: 'bg-slate-700 text-white dark:bg-zinc-200 dark:text-zinc-900' }
                      ] as const
                    ).map((seg) => (
                      <button
                        key={seg.id}
                        type="button"
                        onClick={() => setStatusFilter(seg.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                          statusFilter === seg.id
                            ? seg.activeCls
                            : 'text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                        }`}
                      >
                        <span>{seg.label}</span>
                        <span className={statusFilter === seg.id ? 'opacity-90' : 'text-slate-500 dark:text-zinc-400'}>
                          ({seg.count})
                        </span>
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="w-32">
                      <ReSelect
                        value={configFilter}
                        onChange={(val) => setConfigFilter(val as ConfigFilter)}
                        options={[
                          { value: 'all', label: 'All Configs' },
                          { value: '1_2bhk', label: '1–2 BHK' },
                          { value: '3bhk', label: '3 BHK' },
                          { value: '4bhk_plus', label: '4 BHK / Villa' },
                          { value: 'commercial', label: 'Commercial' },
                          { value: 'plot', label: 'Plot / Land' }
                        ]}
                      />
                    </div>
                    <div className="w-36">
                      <ReSelect
                        value={budgetFilter}
                        onChange={(val) => setBudgetFilter(val as BudgetFilter)}
                        options={[
                          { value: 'all', label: 'All Budgets' },
                          { value: 'under_1_5cr', label: 'Under ₹1.5 Cr' },
                          { value: '1_5_3_5cr', label: '₹1.5 – 3.5 Cr' },
                          { value: '3_5_6cr', label: '₹3.5 – 6 Cr' },
                          { value: 'above_6cr', label: '₹6 Cr+' },
                          { value: 'rental', label: 'Rent / Lease' }
                        ]}
                      />
                    </div>
                    {units.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setOcOnly((v) => !v)}
                        className={`px-2.5 py-1.5 rounded-lg border text-[11.5px] font-medium transition-colors cursor-pointer ${
                          ocOnly
                            ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                            : 'border-slate-200/80 dark:border-white/10 bg-white dark:bg-zinc-900 text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800'
                        }`}
                      >
                        OC Ready
                      </button>
                    )}
                    {(statusFilter !== 'all' ||
                      configFilter !== 'all' ||
                      budgetFilter !== 'all' ||
                      hasSqFtRange ||
                      ocOnly ||
                      categoryFilter !== 'all' ||
                      searchQuery.trim()) && (
                      <button
                        type="button"
                        onClick={handleResetAllFilters}
                        className="px-2 py-1 rounded-lg text-[11.5px] font-medium text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}

            {/* Finder Explorer Content Card Wrapper */}
            <div
              className={
                scope === 'broker'
                  ? 'flex-1 min-h-0 flex flex-col rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-[#14151a]/90 backdrop-blur-xl shadow-2xs overflow-hidden'
                  : ''
              }
            >
              {scope === 'broker' && (() => {
                const isInsideFolder = currentFolderId !== null && !flatMode && Boolean(activeFolder);
                const parentId = activeFolder?.parentId ?? null;
                const parentFolder = parentId ? dirMap[parentId] : null;
                const backLabel = parentFolder ? `Back to ${parentFolder.name}` : 'Back to All Properties';
                const trailNames = breadcrumbs.map((b) => b.name);
                const isBackDropOver = isInsideFolder && dropTargetFolderId === parentId;

                return (
                  <div
                    onDragOver={
                      isInsideFolder
                        ? (e) => {
                            if (!isValidDropTarget(parentId)) return;
                            e.preventDefault();
                            setDropTargetFolderId(parentId);
                          }
                        : undefined
                    }
                    onDragLeave={
                      isInsideFolder
                        ? (e) => {
                            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                              setDropTargetFolderId((prev) => (prev === parentId ? undefined : prev));
                            }
                          }
                        : undefined
                    }
                    onDrop={isInsideFolder ? (e) => void handleDropOnFolder(e, parentId) : undefined}
                    className={`px-3.5 py-2 border-b border-slate-200/70 dark:border-white/[0.06] flex items-center justify-between gap-3 shrink-0 transition-colors ${
                      isBackDropOver
                        ? 'bg-emerald-500/12'
                        : 'bg-slate-50/55 dark:bg-white/[0.02]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {isInsideFolder && activeFolder ? (
                        <>
                          <button
                            type="button"
                            onClick={() => navigateToFolder(parentId)}
                            aria-label={backLabel}
                            data-tahoe-tooltip={backLabel}
                            className="h-8 w-8 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white/85 hover:bg-white dark:bg-white/[0.07] dark:hover:bg-white/[0.13] text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 shadow-2xs"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <div className="min-w-0">
                            <div className="text-[13px] font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                              {activeFolder.name}
                            </div>
                            <div className="text-[11.5px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                              {['All Properties', ...trailNames].join(' / ')}
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="text-[13px] font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                          {windowTitle}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11.5px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                        {totalVisibleCount} {totalVisibleCount === 1 ? 'item' : 'items'}
                      </span>

                      <button
                        type="button"
                        onClick={() => {
                          setLoading(true);
                          void fetchExplorerData();
                        }}
                        aria-label="Refresh Inventory"
                        data-tahoe-tooltip="Refresh Inventory"
                        className="h-8 w-8 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white/85 hover:bg-white dark:bg-white/[0.07] dark:hover:bg-white/[0.13] text-slate-600 hover:text-slate-900 dark:text-zinc-300 dark:hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 shadow-2xs"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-emerald-600 dark:text-emerald-400' : ''}`}
                        />
                      </button>

                      {!isBrokerFlatListOnly && (
                        <BrokerSegmentedControl<'icons' | 'list'>
                          layoutId="broker-properties-canvas-layout"
                          ariaLabel="Layout view mode"
                          compact={false}
                          equalWidth={false}
                          value={effectiveLayout === 'list' ? 'list' : 'icons'}
                          onChange={(next) => setLayoutMode(next as LayoutMode)}
                          options={[
                            {
                              value: 'icons',
                              label: 'Icons View',
                              icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" />,
                              iconOnly: true,
                            },
                            {
                              value: 'list',
                              label: 'List View',
                              icon: <List className="w-3.5 h-3.5 shrink-0" />,
                              iconOnly: true,
                            },
                          ]}
                        />
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Main Workspace Canvas + Non-Shifting Overlay Drawers */}
        <div
          className={
            scope === 'broker'
              ? 'relative flex-1 min-h-0 flex flex-col'
              : 'relative min-h-[540px]'
          }
        >
          {/* Finder Canvas (Full width, never resizes when selecting or opening Preview) */}
          <div
            ref={explorerBodyRef}
            onClick={clearSelection}
            className={
              scope === 'broker'
                ? 'w-full flex-1 min-h-0 p-4 pb-20 overflow-y-auto @container'
                : 'w-full min-h-[540px] p-4 pb-20 overflow-y-auto @container'
            }
          >
            {loading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-32 rounded-xl border border-slate-200/70 dark:border-white/[0.06] bg-slate-100/70 dark:bg-white/[0.04] animate-pulse"
                  />
                ))}
              </div>
            ) : loadError ? (
              <ReEmptyState
                icon={<Folder className="w-7 h-7 text-rose-500" />}
                title="Unable to load directory contents"
                description={loadError}
                action={
                  <button
                    type="button"
                    onClick={() => {
                      setLoading(true);
                      void fetchExplorerData();
                    }}
                    className={RE_BTN_PRIMARY}
                  >
                    Retry
                  </button>
                }
              />
            ) : totalVisibleCount === 0 ? (
              <ReEmptyState
                icon={<FolderPlus className="w-7 h-7 text-slate-400" />}
                title={
                  queryLower
                    ? 'No matching folders or items'
                    : activeFolder
                      ? 'This folder is empty'
                      : scope === 'developer'
                        ? 'No projects or folders yet'
                        : 'No folders or properties yet'
                }
                description={
                  queryLower
                    ? 'Try clearing the search term or switching category filters'
                    : scope === 'developer'
                      ? 'Create a Master Project, add subfolders, or drag existing units here'
                      : 'Create a custom shortlist folder or add a property listing to organize your pipeline'
                }
                action={
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {(isCrossFolderItemFilter || categoryFilter !== 'all' || queryLower) && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleResetAllFilters();
                        }}
                        className={RE_BTN_SECONDARY}
                      >
                        Reset Filters
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingFolder(null);
                        setFolderModalOpen(true);
                      }}
                      className={RE_BTN_SECONDARY}
                    >
                      <FolderPlus className="w-3.5 h-3.5" />
                      New Folder
                    </button>
                    {scope === 'developer' && !activeFolder && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingProject(null);
                          setProjectModalOpen(true);
                        }}
                        className={RE_BTN_PRIMARY}
                      >
                        <Building2 className="w-3.5 h-3.5" />
                        New Project
                      </button>
                    )}
                    {scope === 'broker' && !activeFolder && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setMandateModalOpen(true);
                        }}
                        className={RE_BTN_SECONDARY}
                      >
                        <Building2 className="w-3.5 h-3.5" />
                        New Mandate
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingUnit(null);
                        setEditingProperty(null);
                        setItemModalKind(scope === 'developer' || activeMandate ? 'unit' : 'property');
                        setItemModalOpen(true);
                      }}
                      className={RE_BTN_PRIMARY}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {scope === 'developer' || activeMandate ? 'Add Unit' : 'Add Property'}
                    </button>
                  </div>
                }
              />
            ) : effectiveLayout === 'stacking' ? (
              /* Stacking Elevation View (Developer & Channel Partner Mandates) */
              renderStackingElevation()
            ) : effectiveLayout === 'list' ? (
              scope === 'broker' ? (
                (() => {
                  const hasDirs = sortedListFolders.length > 0;
                  const hasUnits = sortedListUnits.length > 0;
                  const hasProps = sortedListProperties.length > 0;
                  const brokerListVariant: 'folders' | 'units' | 'properties' | 'mixed' =
                    hasDirs && !hasUnits && !hasProps
                      ? 'folders'
                      : hasUnits && !hasDirs && !hasProps
                        ? 'units'
                        : hasProps && !hasDirs && !hasUnits
                          ? 'properties'
                          : 'mixed';

                  const primaryColLabel =
                    brokerListVariant === 'folders'
                      ? activeFolder
                        ? 'Tower / Subfolder'
                        : 'Folder / Project'
                      : brokerListVariant === 'units'
                        ? 'Unit'
                        : brokerListVariant === 'properties'
                          ? 'Property'
                          : 'Listing';

                  const summarizeStatuses = (
                    statuses: string[],
                    inDealCount: number
                  ): string | null => {
                    let avail = 0;
                    let held = 0;
                    let booked = 0;
                    let sold = 0;
                    for (const s of statuses) {
                      if (s === 'Available' || s === 'Active') avail += 1;
                      else if (s === 'Held' || s === 'Reserved' || s === 'Under Offer') held += 1;
                      else if (s === 'Booked') booked += 1;
                      else if (s === 'Sold' || s === 'Rented') sold += 1;
                    }
                    const parts: string[] = [];
                    if (avail > 0) parts.push(`${avail} Avail`);
                    if (held > 0) parts.push(`${held} Held`);
                    if (inDealCount > 0) parts.push(`${inDealCount} In Deal`);
                    if (booked > 0) parts.push(`${booked} Booked`);
                    if (sold > 0) parts.push(`${sold} Sold`);
                    return parts.length > 0 ? parts.join(' · ') : null;
                  };

                  const renderItemColGroup = () => (
                    <colgroup className="hidden @[760px]:table-column-group">
                      <col className="w-[22%]" />
                      <col className="w-[24%]" />
                      <col className="w-[22%]" />
                      <col className="w-[11%]" />
                      <col className="w-[10%]" />
                      <col className="w-[11%]" />
                    </colgroup>
                  );

                  const renderItemTableHead = (
                    firstCol: string,
                    specsCol: string,
                    dealCol: string
                  ) => (
                    <thead>
                      <tr className="border-b border-slate-200/70 dark:border-white/[0.08] text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                        <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => toggleListSort('name')}
                            className="inline-flex items-center justify-center gap-1 mx-auto font-semibold hover:text-slate-800 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                          >
                            <span>{firstCol}</span>
                            {renderSortIcon('name')}
                          </button>
                        </th>
                        <th className="hidden @[560px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap font-semibold">
                          {specsCol}
                        </th>
                        <th className="hidden @[760px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap font-semibold">
                          {dealCol}
                        </th>
                        <th className="hidden @[440px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => toggleListSort('price')}
                            className="inline-flex items-center justify-center gap-1 mx-auto font-semibold hover:text-slate-800 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                          >
                            <span>Price</span>
                            {renderSortIcon('price')}
                          </button>
                        </th>
                        <th className="hidden @[360px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => toggleListSort('status')}
                            className="inline-flex items-center justify-center gap-1 mx-auto font-semibold hover:text-slate-800 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                          >
                            <span>Status</span>
                            {renderSortIcon('status')}
                          </button>
                        </th>
                        <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap font-semibold">
                          Actions
                        </th>
                      </tr>
                    </thead>
                  );

                  const renderUnitRow = (
                    unit: RealEstateUnit,
                    opts: { showProjectInSubline: boolean; showCatBadge: boolean }
                  ) => {
                    const key = `unit:${unit._id}`;
                    const isSelected = selectedKeys.includes(key);
                    const cat = getUnitCategory(unit);
                    const linkedDeal = getDealForUnit(unit);
                    const holdMinsLeft = getHoldMinsLeft(unit);
                    const unitSpecs =
                      cat === 'Agricultural'
                        ? `Survey ${unit.surveyNumber || 'Pending'} · ${formatAreaMetric(
                            unit.carpetAreaSqFt,
                            unit.areaUnit,
                            unit.landAreaValue
                          )} · ${unit.naStatus || 'Agricultural'}`
                        : cat === 'Corporate'
                          ? `${unit.unitType} · ${formatAreaMetric(
                              unit.carpetAreaSqFt,
                              unit.areaUnit,
                              unit.landAreaValue
                            )}${unit.camPerSqFt ? ` · CAM Rs.${unit.camPerSqFt}` : ''}`
                          : `${unit.unitType} · ${formatAreaMetric(
                              unit.carpetAreaSqFt,
                              unit.areaUnit,
                              unit.landAreaValue
                            )} · ${unit.facing}`;
                    const buyerDealText = linkedDeal
                      ? `${linkedDeal.dealNumber} · ${linkedDeal.stage} · ${linkedDeal.clientName}`
                      : holdMinsLeft !== null
                        ? `${holdMinsLeft}m hold · ${unit.heldByBuyerName || 'Buyer'}`
                        : unit.heldByBuyerName
                          ? unit.heldByBuyerName
                          : '—';
                    const unitPrice = formatCompactMoney(unit.totalAgreementValue, unit.currency);
                    const unitContextLine = opts.showProjectInSubline
                      ? `${unit.projectName} · ${unit.tower} · Fl ${unit.floor}`
                      : activeFolder?.kind === 'tower' && !isBrokerFlatListOnly
                        ? `Floor ${unit.floor}`
                        : `${unit.tower} · Floor ${unit.floor}`;

                    return (
                      <tr
                        key={unit._id}
                        draggable
                        onDragStart={(e) => handleDragStart(e, key)}
                        onDragEnd={handleDragEnd}
                        onClick={(e) => handleSelectKey(e, key)}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          setCostSheetUnit(unit);
                        }}
                        onContextMenu={(e) => handleContextMenu(e, key)}
                        className={`border-b border-slate-200/50 dark:border-white/[0.05] last:border-b-0 cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-emerald-500/8'
                            : 'hover:bg-slate-50/90 dark:hover:bg-white/[0.04]'
                        }`}
                      >
                        <td className="py-2.5 px-3 text-left align-middle">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-slate-900 dark:text-zinc-100 tabular-nums">
                              {unit.unitNumber}
                            </span>
                            {unit.isPublicHidden && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-slate-200/80 dark:border-white/10 text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                                <EyeOff className="w-3 h-3" /> Hidden
                              </span>
                            )}
                          </div>
                          <div className="text-[11.5px] text-slate-600 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                            {unitContextLine}
                          </div>
                          <div className="@[760px]:hidden mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                            <span className="@[360px]:hidden">Status: {unit.status}</span>
                            <span className="@[440px]:hidden">Price: {unitPrice}</span>
                            <span className="@[560px]:hidden">Configuration: {unitSpecs}</span>
                            {buyerDealText !== '—' && <span>Buyer / Deal: {buyerDealText}</span>}
                          </div>
                        </td>
                        <td className="hidden @[560px]:table-cell py-2.5 px-3 text-center align-middle text-slate-600 dark:text-zinc-300">
                          <div>{unitSpecs}</div>
                          {opts.showCatBadge && (
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                              {cat}
                            </div>
                          )}
                        </td>
                        <td className="hidden @[760px]:table-cell py-2.5 px-3 text-center align-middle">
                          {buyerDealText === '—' ? (
                            <span className="text-slate-400 dark:text-zinc-500">—</span>
                          ) : (
                            <span
                              className={`whitespace-normal break-words leading-snug ${
                                linkedDeal
                                  ? 'text-indigo-700 dark:text-indigo-300 font-medium'
                                  : holdMinsLeft !== null
                                    ? 'text-amber-700 dark:text-amber-300 font-medium tabular-nums'
                                    : 'text-slate-600 dark:text-zinc-300'
                              }`}
                            >
                              {buyerDealText}
                            </span>
                          )}
                        </td>
                        <td className="hidden @[440px]:table-cell py-2.5 px-3 text-center align-middle font-semibold text-slate-900 dark:text-zinc-100 tabular-nums">
                          <div>{unitPrice}</div>
                          {unit.isOcReceived && (
                            <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                              OC Ready
                            </div>
                          )}
                        </td>
                        <td className="hidden @[360px]:table-cell py-2.5 px-3 text-center align-middle">
                          <div className="flex flex-wrap items-center justify-center gap-1.5">
                            <span
                              className={`px-2 py-0.5 rounded-md border text-[11.5px] font-medium ${getStatusAccentClass(unit.status)}`}
                            >
                              {unit.status}
                            </span>
                            {isActiveDeal(linkedDeal) && (
                              <span className="px-2 py-0.5 rounded-md border border-sky-500/25 bg-sky-500/10 text-[11.5px] font-medium text-sky-700 dark:text-sky-300">
                                In Deal
                              </span>
                            )}
                          </div>
                        </td>
                        <td
                          className="py-2.5 px-3 text-center align-middle"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex flex-nowrap items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => openPreviewForKey(key)}
                              aria-label="Preview Unit Details"
                              data-tahoe-tooltip="Quick View"
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-white/10 cursor-pointer"
                            >
                              <ListChecks className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setCostSheetUnit(unit)}
                              aria-label="Cost Sheet"
                              data-tahoe-tooltip="Cost Sheet"
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-white/10 cursor-pointer"
                            >
                              <Calculator className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingUnit(unit);
                                setEditingProperty(null);
                                setItemModalKind('unit');
                                setItemModalOpen(true);
                              }}
                              aria-label="Edit Unit"
                              data-tahoe-tooltip="Edit Unit"
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-white/10 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => requestDeleteUnit(unit, e)}
                              aria-label="Delete Unit"
                              data-tahoe-tooltip="Delete Unit"
                              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  };

                  const renderPropertyRow = (
                    prop: RealEstateProperty,
                    opts: { showSegmentMeta: boolean }
                  ) => {
                    const key = `prop:${prop._id}`;
                    const isSelected = selectedKeys.includes(key);
                    const cat = getPropertyCategory(prop);
                    const isCoBroke = prop.inventoryCategory === 'Co-Broking Network';
                    const isUnmasked = Boolean(unmaskedProperties[prop._id]);
                    const linkedDeal = getDealForProperty(prop);
                    const propSpecs =
                      cat === 'Agricultural'
                        ? `Survey ${prop.surveyNumber || 'Pending'} · ${formatAreaMetric(
                            prop.carpetAreaSqFt ?? prop.builtUpAreaSqFt,
                            prop.areaUnit,
                            prop.landAreaValue
                          )} · ${prop.naStatus || 'Agricultural'}`
                        : cat === 'Corporate'
                          ? `${prop.propertyType} · ${formatAreaMetric(
                              prop.carpetAreaSqFt ?? prop.builtUpAreaSqFt,
                              prop.areaUnit,
                              prop.landAreaValue
                            )}${prop.camPerSqFt ? ` · CAM Rs.${prop.camPerSqFt}` : ''}`
                          : `${prop.propertyType} · ${prop.bedrooms}BHK · ${formatAreaMetric(
                              prop.carpetAreaSqFt ?? prop.builtUpAreaSqFt,
                              prop.areaUnit,
                              prop.landAreaValue
                            )}`;
                    const dealText = linkedDeal
                      ? `${linkedDeal.dealNumber} · ${linkedDeal.stage} · ${linkedDeal.clientName}`
                      : '—';
                    const propPrice = formatCompactMoney(prop.price, prop.currency);
                    const segmentMeta = prop.inventoryCategory || cat;

                    return (
                      <tr
                        key={prop._id}
                        draggable
                        onDragStart={(e) => handleDragStart(e, key)}
                        onDragEnd={handleDragEnd}
                        onClick={(e) => handleSelectKey(e, key)}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          setEditingUnit(null);
                          setEditingProperty(prop);
                          setItemModalOpen(true);
                        }}
                        onContextMenu={(e) => handleContextMenu(e, key)}
                        className={`border-b border-slate-200/50 dark:border-white/[0.05] last:border-b-0 cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-emerald-500/8'
                            : 'hover:bg-slate-50/90 dark:hover:bg-white/[0.04]'
                        }`}
                      >
                        <td className="py-2.5 px-3 text-left align-middle">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                              {prop.title}
                            </span>
                            {prop.isPublicHidden && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-slate-200/80 dark:border-white/10 text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                                <EyeOff className="w-3 h-3" /> Hidden
                              </span>
                            )}
                          </div>
                          <div className="text-[11.5px] text-slate-600 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                            {prop.community}, {prop.city}
                            {isCoBroke && (
                              <span className="ml-1.5 text-amber-600 dark:text-amber-300">
                                · Co-Broking {isUnmasked ? '(Owner Revealed)' : '(Masked)'}
                              </span>
                            )}
                          </div>
                          <div className="@[760px]:hidden mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                            <span className="@[360px]:hidden">Status: {prop.status}</span>
                            <span className="@[440px]:hidden">Price: {propPrice}</span>
                            <span className="@[560px]:hidden">Specs: {propSpecs}</span>
                            {dealText !== '—' && <span>Deal: {dealText}</span>}
                          </div>
                        </td>
                        <td className="hidden @[560px]:table-cell py-2.5 px-3 text-center align-middle text-slate-600 dark:text-zinc-300">
                          <div>{propSpecs}</div>
                          {opts.showSegmentMeta && (!activeFolder || activeFolder.name !== segmentMeta) && (
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                              {segmentMeta}
                            </div>
                          )}
                        </td>
                        <td className="hidden @[760px]:table-cell py-2.5 px-3 text-center align-middle">
                          {dealText === '—' ? (
                            <span className="text-slate-400 dark:text-zinc-500">—</span>
                          ) : (
                            <span className="text-indigo-700 dark:text-indigo-300 font-medium whitespace-normal break-words leading-snug">
                              {dealText}
                            </span>
                          )}
                        </td>
                        <td className="hidden @[440px]:table-cell py-2.5 px-3 text-center align-middle font-semibold text-slate-900 dark:text-zinc-100 tabular-nums">
                          {propPrice}
                        </td>
                        <td className="hidden @[360px]:table-cell py-2.5 px-3 text-center align-middle">
                          <div className="flex flex-wrap items-center justify-center gap-1.5">
                            <span
                              className={`px-2 py-0.5 rounded-md border text-[11.5px] font-medium ${getStatusAccentClass(prop.status)}`}
                            >
                              {prop.status}
                            </span>
                            {isActiveDeal(linkedDeal) && (
                              <span className="px-2 py-0.5 rounded-md border border-sky-500/25 bg-sky-500/10 text-[11.5px] font-medium text-sky-700 dark:text-sky-300">
                                In Deal
                              </span>
                            )}
                          </div>
                        </td>
                        <td
                          className="py-2.5 px-3 text-center align-middle"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex flex-nowrap items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => openPreviewForKey(key)}
                              aria-label="Preview Property Details"
                              data-tahoe-tooltip="Quick View"
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-white/10 cursor-pointer"
                            >
                              <ListChecks className="w-3.5 h-3.5" />
                            </button>
                            {onOpenBrochure && (
                              <button
                                type="button"
                                onClick={() => onOpenBrochure(prop)}
                                aria-label="Auto-Branded Brochure"
                                data-tahoe-tooltip="Auto-Branded Brochure"
                                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-white/10 cursor-pointer"
                              >
                                <FileText className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingUnit(null);
                                setEditingProperty(prop);
                                setItemModalOpen(true);
                              }}
                              aria-label="Edit Property"
                              data-tahoe-tooltip="Edit Property"
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-white/10 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => requestDeleteProperty(prop, e)}
                              aria-label="Delete Property"
                              data-tahoe-tooltip="Delete Property"
                              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  };

                  // All Inventory / Cross-Folder Filter View: structured Project & Portfolio sections
                  if (isBrokerFlatListOnly) {
                    const projectSectionMap = new Map<
                      string,
                      {
                        key: string;
                        title: string;
                        subtitle: string;
                        units: RealEstateUnit[];
                      }
                    >();
                    for (const unit of sortedListUnits) {
                      const proj = unit.projectId ? projectMap[unit.projectId] : undefined;
                      const mandate = unit.projectId ? mandateByProjectId[unit.projectId] : undefined;
                      const groupKey = proj?._id || unit.projectId || unit.projectName || 'mandate';
                      let section = projectSectionMap.get(groupKey);
                      if (!section) {
                        const title =
                          proj?.name ||
                          mandate?.projectName ||
                          unit.projectName ||
                          'Mandate Inventory';
                        const rolePart = mandate
                          ? `${mandate.mandateType} · ${mandate.commissionSlabPct}% Slab`
                          : proj?.developerName || 'Project Mandate';
                        const subtitle = `${rolePart}${proj?.city ? ` · ${proj.city}` : ''}`;
                        section = { key: groupKey, title, subtitle, units: [] };
                        projectSectionMap.set(groupKey, section);
                      }
                      section.units.push(unit);
                    }

                    const portfolioSectionMap = new Map<
                      string,
                      {
                        key: string;
                        title: string;
                        properties: RealEstateProperty[];
                      }
                    >();
                    for (const prop of sortedListProperties) {
                      const propDir = prop.folderId ? dirMap[prop.folderId] : undefined;
                      const groupTitle =
                        propDir?.name || prop.inventoryCategory || 'Direct Listings';
                      const groupKey = propDir?._id || `segment:${groupTitle}`;
                      let section = portfolioSectionMap.get(groupKey);
                      if (!section) {
                        section = { key: groupKey, title: groupTitle, properties: [] };
                        portfolioSectionMap.set(groupKey, section);
                      }
                      section.properties.push(prop);
                    }

                    const projectSections = Array.from(projectSectionMap.values());
                    const portfolioSections = Array.from(portfolioSectionMap.values());

                    return (
                      <div className="space-y-5" onClick={(e) => e.stopPropagation()}>
                        {projectSections.map((sec) => {
                          const inDealCount = sec.units.filter((u) =>
                            isActiveDeal(getDealForUnit(u))
                          ).length;
                          const summaryText = summarizeStatuses(
                            sec.units.map((u) => u.status),
                            inDealCount
                          );
                          return (
                            <section key={sec.key} className="space-y-2">
                              <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
                                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
                                  <h3 className="text-[13px] font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                                    {sec.title}
                                  </h3>
                                  <span className="text-[11.5px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                                    {sec.subtitle}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2 text-[11.5px] tabular-nums shrink-0">
                                  {summaryText && (
                                    <span className="hidden sm:inline text-slate-600 dark:text-zinc-300">
                                      {summaryText}
                                    </span>
                                  )}
                                  <span className="text-slate-500 dark:text-zinc-400 font-medium">
                                    {sec.units.length} {sec.units.length === 1 ? 'unit' : 'units'}
                                  </span>
                                </div>
                              </div>
                              <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/70 dark:bg-zinc-950/35">
                                <table className="w-full @[760px]:table-fixed text-left border-collapse text-xs">
                                  {renderItemColGroup()}
                                  {renderItemTableHead('Unit', 'Configuration', 'Buyer / Deal')}
                                  <tbody>
                                    {sec.units.map((unit) =>
                                      renderUnitRow(unit, {
                                        showProjectInSubline: false,
                                        showCatBadge: false,
                                      })
                                    )}
                                  </tbody>
                                </table>
                              </div>
                            </section>
                          );
                        })}

                        {portfolioSections.map((sec) => {
                          const inDealCount = sec.properties.filter((p) =>
                            isActiveDeal(getDealForProperty(p))
                          ).length;
                          const summaryText = summarizeStatuses(
                            sec.properties.map((p) => p.status),
                            inDealCount
                          );
                          const distinctCats = Array.from(
                            new Set(sec.properties.map((p) => getPropertyCategory(p)))
                          );
                          const subtitleText =
                            distinctCats.length === 1
                              ? distinctCats[0]
                              : `${distinctCats.join(' · ')}`;
                          return (
                            <section key={sec.key} className="space-y-2">
                              <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
                                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
                                  <h3 className="text-[13px] font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                                    {sec.title}
                                  </h3>
                                  <span className="text-[11.5px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                                    {subtitleText}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2 text-[11.5px] tabular-nums shrink-0">
                                  {summaryText && (
                                    <span className="hidden sm:inline text-slate-600 dark:text-zinc-300">
                                      {summaryText}
                                    </span>
                                  )}
                                  <span className="text-slate-500 dark:text-zinc-400 font-medium">
                                    {sec.properties.length}{' '}
                                    {sec.properties.length === 1 ? 'listing' : 'listings'}
                                  </span>
                                </div>
                              </div>
                              <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/70 dark:bg-zinc-950/35">
                                <table className="w-full @[760px]:table-fixed text-left border-collapse text-xs">
                                  {renderItemColGroup()}
                                  {renderItemTableHead('Property', 'Type & Specs', 'Active Deal')}
                                  <tbody>
                                    {sec.properties.map((prop) =>
                                      renderPropertyRow(prop, { showSegmentMeta: false })
                                    )}
                                  </tbody>
                                </table>
                              </div>
                            </section>
                          );
                        })}
                      </div>
                    );
                  }

                  // Folder-scoped List View (Tailored per depth: folders -> units -> properties -> mixed)
                  return (
                    <div
                      className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/70 dark:bg-zinc-950/35"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <table className="w-full text-left border-collapse text-xs">
                        {brokerListVariant === 'folders' ? (
                          <>
                            <thead>
                              <tr className="border-b border-slate-200/70 dark:border-white/[0.08] text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                                <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => toggleListSort('name')}
                                    className="inline-flex items-center justify-center gap-1 mx-auto font-semibold hover:text-slate-800 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                                  >
                                    <span>{primaryColLabel}</span>
                                    {renderSortIcon('name')}
                                  </button>
                                </th>
                                <th className="hidden @[480px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap font-semibold">
                                  Category
                                </th>
                                <th className="hidden @[660px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap font-semibold">
                                  Inventory
                                </th>
                                <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap font-semibold">
                                  Actions
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {sortedListFolders.map((dir) => {
                                const key = `dir:${dir._id}`;
                                const isSelected = selectedKeys.includes(key);
                                const isDropOver = dropTargetFolderId === dir._id;
                                const cat = normalizeCategory(dir.category);
                                const proj =
                                  (dir.projectId && projectMap[dir.projectId]) ||
                                  (dir.projectCode && projectMap[dir.projectCode]) ||
                                  undefined;
                                const mandate =
                                  (dir.projectId && mandateByProjectId[dir.projectId]) ||
                                  (dir.projectCode && mandateByProjectId[dir.projectCode]) ||
                                  undefined;
                                const count = getFolderItemCount(dir);
                                const fb = getFolderBreakdown(dir);
                                const folderRole = mandate
                                  ? `${mandate.mandateType} · ${mandate.commissionSlabPct}% Slab`
                                  : dir.kind === 'project_root'
                                    ? 'Project'
                                    : dir.kind === 'tower'
                                      ? cat === 'Agricultural'
                                        ? 'Zone / Sector'
                                        : 'Tower / Wing'
                                      : dir.kind === 'collection'
                                        ? 'Shared Shortlist'
                                        : 'Folder';
                                const folderSubline = `${folderRole}${proj?.city ? ` · ${proj.city}` : ''}`;
                                const folderSummary =
                                  fb.total > 0
                                    ? `${fb.available} Avail${fb.held > 0 ? ` · ${fb.held} Held` : ''} · ${fb.booked} Book · ${fb.sold} Sold${fb.inDeal > 0 ? ` · ${fb.inDeal} In Deal` : ''}`
                                    : `${count} ${count === 1 ? 'item' : 'items'}`;

                                return (
                                  <tr
                                    key={dir._id}
                                    draggable
                                    onDragStart={(e) => handleDragStart(e, key)}
                                    onDragEnd={handleDragEnd}
                                    onDragOver={(e) => {
                                      if (!isValidDropTarget(dir._id)) return;
                                      e.preventDefault();
                                      setDropTargetFolderId(dir._id);
                                    }}
                                    onDragLeave={(e) => {
                                      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                                        setDropTargetFolderId((prev) =>
                                          prev === dir._id ? undefined : prev
                                        );
                                      }
                                    }}
                                    onDrop={(e) => void handleDropOnFolder(e, dir._id)}
                                    onClick={(e) => handleSelectKey(e, key)}
                                    onDoubleClick={(e) => {
                                      e.stopPropagation();
                                      navigateToFolder(dir._id);
                                    }}
                                    onContextMenu={(e) => handleContextMenu(e, key)}
                                    className={`border-b border-slate-200/50 dark:border-white/[0.05] last:border-b-0 cursor-pointer transition-colors ${
                                      isDropOver
                                        ? 'bg-emerald-500/15'
                                        : isSelected
                                          ? 'bg-emerald-500/8'
                                          : 'hover:bg-slate-50/90 dark:hover:bg-white/[0.04]'
                                    }`}
                                  >
                                    <td className="py-2.5 px-3 text-left align-middle">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span className="font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                                          {dir.name}
                                        </span>
                                        {dir.isPublicHidden && (
                                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-slate-200/80 dark:border-white/10 text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                                            <EyeOff className="w-3 h-3" /> Hidden
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-[11.5px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                                        {folderSubline}
                                      </div>
                                      <div className="@[660px]:hidden mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                                        <span className="@[480px]:hidden">
                                          Category: {getCategoryLabel(cat)}
                                        </span>
                                        <span>Inventory: {folderSummary}</span>
                                      </div>
                                    </td>
                                    <td className="hidden @[480px]:table-cell py-2.5 px-3 text-center align-middle text-slate-600 dark:text-zinc-300">
                                      {getCategoryLabel(cat)}
                                    </td>
                                    <td className="hidden @[660px]:table-cell py-2.5 px-3 text-center align-middle text-slate-600 dark:text-zinc-400 tabular-nums">
                                      {folderSummary}
                                    </td>
                                    <td
                                      className="py-2.5 px-3 text-center align-middle"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <div className="inline-flex flex-nowrap items-center justify-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => openPreviewForKey(key)}
                                          aria-label="Preview Details"
                                          data-tahoe-tooltip="Quick View"
                                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-white/10 cursor-pointer"
                                        >
                                          <ListChecks className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setShareDirectory(dir)}
                                          aria-label="Share Folder"
                                          data-tahoe-tooltip="Share Folder"
                                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-white/10 cursor-pointer"
                                        >
                                          <Share2 className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleEditKey(key)}
                                          aria-label={
                                            dir.kind === 'project_root' ? 'Edit Project' : 'Edit / Rename'
                                          }
                                          data-tahoe-tooltip={
                                            dir.kind === 'project_root' ? 'Edit Project' : 'Edit / Rename'
                                          }
                                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-white/10 cursor-pointer"
                                        >
                                          <Edit3 className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void handleToggleVisibility({
                                              folderIds: [dir._id],
                                              isPublicHidden: !dir.isPublicHidden
                                            })
                                          }
                                          aria-label={dir.isPublicHidden ? 'Show in Public' : 'Hide from Public'}
                                          data-tahoe-tooltip={
                                            dir.isPublicHidden ? 'Show in Public' : 'Hide from Public'
                                          }
                                          className={`p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer ${
                                            dir.isPublicHidden
                                              ? 'text-amber-600 dark:text-amber-300'
                                              : 'text-slate-500 dark:text-zinc-400'
                                          }`}
                                        >
                                          {dir.isPublicHidden ? (
                                            <Eye className="w-3.5 h-3.5" />
                                          ) : (
                                            <EyeOff className="w-3.5 h-3.5" />
                                          )}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={(e) => requestDeleteFolder(dir, e)}
                                          aria-label="Delete Folder"
                                          data-tahoe-tooltip="Delete Folder"
                                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </>
                        ) : (
                          <>
                            {renderItemTableHead(
                              primaryColLabel,
                              brokerListVariant === 'units'
                                ? 'Configuration'
                                : brokerListVariant === 'properties'
                                  ? 'Type & Specs'
                                  : 'Specs & Category',
                              brokerListVariant === 'properties' ? 'Active Deal' : 'Buyer / Deal'
                            )}
                            <tbody>
                              {sortedListFolders.map((dir) => {
                                const key = `dir:${dir._id}`;
                                const isSelected = selectedKeys.includes(key);
                                const isDropOver = dropTargetFolderId === dir._id;
                                const cat = normalizeCategory(dir.category);
                                const proj =
                                  (dir.projectId && projectMap[dir.projectId]) ||
                                  (dir.projectCode && projectMap[dir.projectCode]) ||
                                  undefined;
                                const mandate =
                                  (dir.projectId && mandateByProjectId[dir.projectId]) ||
                                  (dir.projectCode && mandateByProjectId[dir.projectCode]) ||
                                  undefined;
                                const count = getFolderItemCount(dir);
                                const fb = getFolderBreakdown(dir);
                                const folderRole = mandate
                                  ? `${mandate.mandateType} · ${mandate.commissionSlabPct}% Slab`
                                  : dir.kind === 'project_root'
                                    ? 'Project'
                                    : dir.kind === 'tower'
                                      ? cat === 'Agricultural'
                                        ? 'Zone / Sector'
                                        : 'Tower / Wing'
                                      : dir.kind === 'collection'
                                        ? 'Shared Shortlist'
                                        : 'Folder';
                                const folderSubline = `${folderRole}${proj?.city ? ` · ${proj.city}` : ''}`;
                                const folderSummary =
                                  fb.total > 0
                                    ? `${fb.available} Avail${fb.held > 0 ? ` · ${fb.held} Held` : ''} · ${fb.booked} Book · ${fb.sold} Sold`
                                    : `${count} ${count === 1 ? 'item' : 'items'}`;
                                return (
                                  <tr
                                    key={dir._id}
                                    draggable
                                    onDragStart={(e) => handleDragStart(e, key)}
                                    onDragEnd={handleDragEnd}
                                    onDragOver={(e) => {
                                      if (!isValidDropTarget(dir._id)) return;
                                      e.preventDefault();
                                      setDropTargetFolderId(dir._id);
                                    }}
                                    onDragLeave={(e) => {
                                      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                                        setDropTargetFolderId((prev) =>
                                          prev === dir._id ? undefined : prev
                                        );
                                      }
                                    }}
                                    onDrop={(e) => void handleDropOnFolder(e, dir._id)}
                                    onClick={(e) => handleSelectKey(e, key)}
                                    onDoubleClick={(e) => {
                                      e.stopPropagation();
                                      navigateToFolder(dir._id);
                                    }}
                                    onContextMenu={(e) => handleContextMenu(e, key)}
                                    className={`border-b border-slate-200/50 dark:border-white/[0.05] last:border-b-0 cursor-pointer transition-colors ${
                                      isDropOver
                                        ? 'bg-emerald-500/15'
                                        : isSelected
                                          ? 'bg-emerald-500/8'
                                          : 'hover:bg-slate-50/90 dark:hover:bg-white/[0.04]'
                                    }`}
                                  >
                                    <td className="py-2.5 px-3 text-left align-middle">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span className="font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                                          {dir.name}
                                        </span>
                                        {dir.isPublicHidden && (
                                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-slate-200/80 dark:border-white/10 text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                                            <EyeOff className="w-3 h-3" /> Hidden
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-[11.5px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                                        {folderSubline}
                                      </div>
                                    </td>
                                    <td className="hidden @[560px]:table-cell py-2.5 px-3 text-center align-middle text-slate-600 dark:text-zinc-300 tabular-nums">
                                      <div>{getCategoryLabel(cat)}</div>
                                      <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                                        {folderSummary}
                                      </div>
                                    </td>
                                    <td className="hidden @[760px]:table-cell py-2.5 px-3 text-center align-middle text-slate-500 dark:text-zinc-400 tabular-nums">
                                      {count} {count === 1 ? 'item' : 'items'}
                                    </td>
                                    <td className="hidden @[440px]:table-cell py-2.5 px-3 text-center align-middle text-slate-400 dark:text-zinc-500">
                                      —
                                    </td>
                                    <td className="hidden @[360px]:table-cell py-2.5 px-3 text-center align-middle">
                                      <span className="px-2 py-0.5 rounded-md border border-slate-200/80 dark:border-white/10 text-[11.5px] font-medium text-slate-600 dark:text-zinc-300">
                                        Folder
                                      </span>
                                    </td>
                                    <td
                                      className="py-2.5 px-3 text-center align-middle"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <div className="inline-flex flex-nowrap items-center justify-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => openPreviewForKey(key)}
                                          aria-label="Preview Details"
                                          data-tahoe-tooltip="Quick View"
                                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-white/10 cursor-pointer"
                                        >
                                          <ListChecks className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleEditKey(key)}
                                          aria-label="Edit Folder"
                                          data-tahoe-tooltip="Edit Folder"
                                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-white/10 cursor-pointer"
                                        >
                                          <Edit3 className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={(e) => requestDeleteFolder(dir, e)}
                                          aria-label="Delete Folder"
                                          data-tahoe-tooltip="Delete Folder"
                                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                              {sortedListUnits.map((unit) =>
                                renderUnitRow(unit, {
                                  showProjectInSubline: false,
                                  showCatBadge: brokerListVariant === 'mixed',
                                })
                              )}
                              {sortedListProperties.map((prop) =>
                                renderPropertyRow(prop, { showSegmentMeta: false })
                              )}
                            </tbody>
                          </>
                        )}
                      </table>
                    </div>
                  );
                })()
              ) : (
              /* Table List View (Developer OS unchanged) */
              <div
                className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/70 dark:bg-zinc-950/35"
                onClick={(e) => e.stopPropagation()}
              >
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200/70 dark:border-white/[0.08] text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                      <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => toggleListSort('name')}
                          className="inline-flex items-center justify-center gap-1 mx-auto font-semibold hover:text-slate-800 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                        >
                          <span>Name</span>
                          {renderSortIcon('name')}
                        </button>
                      </th>
                      <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap font-semibold">
                        Segment
                      </th>
                      <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap font-semibold">
                        Specs / Buyer / Deal
                      </th>
                      <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => toggleListSort('price')}
                          className="inline-flex items-center justify-center gap-1 mx-auto font-semibold hover:text-slate-800 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                        >
                          <span>Price</span>
                          {renderSortIcon('price')}
                        </button>
                      </th>
                      <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => toggleListSort('status')}
                          className="inline-flex items-center justify-center gap-1 mx-auto font-semibold hover:text-slate-800 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                        >
                          <span>Status &amp; Visibility</span>
                          {renderSortIcon('status')}
                        </button>
                      </th>
                      <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap font-semibold">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedListFolders.map((dir) => {
                      const key = `dir:${dir._id}`;
                      const isSelected = selectedKeys.includes(key);
                      const isDropOver = dropTargetFolderId === dir._id;
                      const cat = normalizeCategory(dir.category);
                      const proj =
                        (dir.projectId && projectMap[dir.projectId]) ||
                        (dir.projectCode && projectMap[dir.projectCode]) ||
                        undefined;
                      const count = getFolderItemCount(dir);
                      const fb = getFolderBreakdown(dir);
                      return (
                        <tr
                          key={dir._id}
                          draggable
                          onDragStart={(e) => handleDragStart(e, key)}
                          onDragEnd={handleDragEnd}
                          onDragOver={(e) => {
                            if (!isValidDropTarget(dir._id)) return;
                            e.preventDefault();
                            setDropTargetFolderId(dir._id);
                          }}
                          onDragLeave={(e) => {
                            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                              setDropTargetFolderId((prev) => (prev === dir._id ? undefined : prev));
                            }
                          }}
                          onDrop={(e) => void handleDropOnFolder(e, dir._id)}
                          onClick={(e) => handleSelectKey(e, key)}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            navigateToFolder(dir._id);
                          }}
                          onContextMenu={(e) => handleContextMenu(e, key)}
                          className={`border-b border-slate-200/50 dark:border-white/[0.05] cursor-pointer transition-colors ${
                            isDropOver
                              ? 'bg-emerald-500/15'
                              : isSelected
                                ? 'bg-emerald-500/8'
                                : 'hover:bg-slate-50/90 dark:hover:bg-white/[0.04]'
                          }`}
                        >
                          <td className="py-2.5 px-3 text-left align-middle">
                            <div className="flex items-center gap-2.5">
                              <span
                                className={`p-1.5 rounded-lg border shrink-0 ${getCategoryAccentBg(cat)}`}
                              >
                                {renderCategoryIcon(cat, dir.kind, 'w-4 h-4')}
                              </span>
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                                  {dir.name}
                                </div>
                                <div className="text-[11.5px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                                  {getFolderKindLabel(dir)} {proj ? `/ ${proj.city}` : ''}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-center align-middle text-slate-600 dark:text-zinc-300">
                            {getCategoryLabel(cat)}
                          </td>
                          <td className="py-2.5 px-3 text-center align-middle text-slate-600 dark:text-zinc-400 tabular-nums">
                            {fb.total > 0 ? (
                              <span>
                                {fb.available} Avail · {fb.booked} Book · {fb.sold} Sold
                                {fb.inDeal > 0 ? ` · ${fb.inDeal} In Deal` : ''}
                              </span>
                            ) : (
                              <span>{count} items</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center align-middle text-slate-500 dark:text-zinc-400">
                            Folder
                          </td>
                          <td className="py-2.5 px-3 text-center align-middle">
                            <div className="flex items-center justify-center gap-1.5">
                              {dir.isPublicHidden ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-200/80 dark:border-white/10 text-[11.5px] text-slate-500 dark:text-zinc-400">
                                  <EyeOff className="w-3 h-3" /> Hidden
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-emerald-500/20 bg-emerald-500/8 text-[11.5px] text-emerald-700 dark:text-emerald-300">
                                  <Eye className="w-3 h-3" /> Public
                                </span>
                              )}
                            </div>
                          </td>
                          <td
                            className="py-2.5 px-3 text-center align-middle"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex flex-nowrap items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => setShareDirectory(dir)}
                                aria-label="Share Folder"
                                data-tahoe-tooltip="Share Folder"
                                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-white/10 cursor-pointer"
                              >
                                <Share2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleEditKey(key)}
                                aria-label={dir.kind === 'project_root' ? 'Edit Project' : 'Edit / Rename'}
                                data-tahoe-tooltip={dir.kind === 'project_root' ? 'Edit Project' : 'Edit / Rename'}
                                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-white/10 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleToggleVisibility({
                                    folderIds: [dir._id],
                                    isPublicHidden: !dir.isPublicHidden
                                  })
                                }
                                aria-label={dir.isPublicHidden ? 'Show in Public' : 'Hide from Public'}
                                data-tahoe-tooltip={dir.isPublicHidden ? 'Show in Public' : 'Hide from Public'}
                                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-white/10 cursor-pointer"
                              >
                                {dir.isPublicHidden ? (
                                  <Eye className="w-3.5 h-3.5" />
                                ) : (
                                  <EyeOff className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={(e) => requestDeleteFolder(dir, e)}
                                aria-label="Delete Folder"
                                data-tahoe-tooltip="Delete Folder"
                                className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}

                    {sortedListUnits.map((unit) => {
                        const key = `unit:${unit._id}`;
                        const isSelected = selectedKeys.includes(key);
                        const cat = getUnitCategory(unit);
                        const linkedDeal = getDealForUnit(unit);
                        const holdMinsLeft = getHoldMinsLeft(unit);
                        return (
                          <tr
                            key={unit._id}
                            draggable
                            onDragStart={(e) => handleDragStart(e, key)}
                            onDragEnd={handleDragEnd}
                            onClick={(e) => handleSelectKey(e, key)}
                            onDoubleClick={(e) => {
                              e.stopPropagation();
                              setCostSheetUnit(unit);
                            }}
                            onContextMenu={(e) => handleContextMenu(e, key)}
                            className={`border-b border-slate-200/50 dark:border-white/[0.05] cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-emerald-500/8'
                                : 'hover:bg-slate-50/90 dark:hover:bg-white/[0.04]'
                            }`}
                          >
                            <td className="py-2.5 px-3 text-left align-middle">
                              <div className="font-semibold text-slate-900 dark:text-zinc-100 tabular-nums">
                                {unit.unitNumber}
                              </div>
                              <div className="text-[11.5px] text-slate-600 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                                {unit.projectName} / {unit.tower} / Fl {unit.floor}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-center align-middle text-slate-600 dark:text-zinc-300">
                              {cat}
                            </td>
                            <td className="py-2.5 px-3 text-center align-middle text-slate-600 dark:text-zinc-300">
                              <div>
                                {cat === 'Agricultural'
                                  ? `Survey ${unit.surveyNumber || 'Pending'} / ${formatAreaMetric(
                                      unit.carpetAreaSqFt,
                                      unit.areaUnit,
                                      unit.landAreaValue
                                    )} / ${unit.naStatus || 'Agricultural'}`
                                  : cat === 'Corporate'
                                    ? `${unit.unitType} / ${formatAreaMetric(
                                        unit.carpetAreaSqFt,
                                        unit.areaUnit,
                                        unit.landAreaValue
                                      )}${unit.camPerSqFt ? ` / CAM Rs.${unit.camPerSqFt}` : ''}`
                                    : `${unit.unitType} / ${formatAreaMetric(
                                        unit.carpetAreaSqFt,
                                        unit.areaUnit,
                                        unit.landAreaValue
                                      )} / ${unit.facing}`}
                              </div>
                              {(linkedDeal || unit.heldByBuyerName || holdMinsLeft !== null) && (
                                <div className="mt-0.5 text-[11.5px] text-indigo-700 dark:text-indigo-300 whitespace-normal break-words leading-snug">
                                  {linkedDeal
                                    ? `${linkedDeal.dealNumber} · ${linkedDeal.stage} · ${linkedDeal.clientName}`
                                    : holdMinsLeft !== null
                                      ? `${holdMinsLeft}m hold · ${unit.heldByBuyerName || 'Buyer'}`
                                      : `${unit.status} · ${unit.heldByBuyerName}`}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-center align-middle font-semibold text-slate-900 dark:text-zinc-100 tabular-nums">
                              {formatCompactMoney(unit.totalAgreementValue, unit.currency)}
                            </td>
                            <td className="py-2.5 px-3 text-center align-middle">
                              <div className="flex flex-wrap items-center justify-center gap-1.5">
                                <span
                                  className={`px-2 py-0.5 rounded-md border text-[11.5px] font-medium ${getStatusAccentClass(unit.status)}`}
                                >
                                  {unit.status}
                                </span>
                                {isActiveDeal(linkedDeal) && (
                                  <span className="px-2 py-0.5 rounded-md border border-sky-500/25 bg-sky-500/10 text-[11.5px] font-medium text-sky-700 dark:text-sky-300">
                                    In Deal
                                  </span>
                                )}
                                {unit.isPublicHidden && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-slate-200/80 dark:border-white/10 text-[11.5px] text-slate-600 dark:text-zinc-400">
                                    <EyeOff className="w-3 h-3" /> Hidden
                                  </span>
                                )}
                              </div>
                            </td>
                            <td
                              className="py-2.5 px-3 text-center align-middle"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="inline-flex flex-nowrap items-center justify-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setCostSheetUnit(unit)}
                                  aria-label="Cost Sheet"
                                  data-tahoe-tooltip="Cost Sheet"
                                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-white/10 cursor-pointer"
                                >
                                  <Calculator className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingUnit(unit);
                                    setEditingProperty(null);
                                    setItemModalKind('unit');
                                    setItemModalOpen(true);
                                  }}
                                  aria-label="Edit Unit"
                                  data-tahoe-tooltip="Edit Unit"
                                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-white/10 cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => requestDeleteUnit(unit, e)}
                                  aria-label="Delete Unit"
                                  data-tahoe-tooltip="Delete Unit"
                                  className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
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
              )
            ) : useRootDeveloperSections || showBrokerFloorStack ? (
              <div className="space-y-5">
                {useRootDeveloperSections ? (
                  (() => {
                    const sections = [
                      ...rootDeveloperSections.developerSections.map((sec) => ({
                        key: `dev:${sec.developerName}`,
                        title: sec.developerName,
                        dirs: sec.dirs,
                      })),
                      ...(rootDeveloperSections.otherRootFolders.length > 0
                        ? [
                            {
                              key: 'direct-resale-network',
                              title:
                                rootDeveloperSections.developerSections.length > 0
                                  ? 'Direct, Resale & Network'
                                  : '',
                              dirs: rootDeveloperSections.otherRootFolders,
                            },
                          ]
                        : []),
                    ];
                    const getSectionSpanClass = (len: number) => {
                      if (len <= 1) return 'col-span-1';
                      if (len === 2) return 'col-span-1 @[480px]:col-span-2';
                      if (len === 3) return 'col-span-1 @[480px]:col-span-2 @[740px]:col-span-3';
                      return 'col-span-full';
                    };
                    const getSectionInnerGridClass = (len: number) => {
                      if (len <= 1) return 'grid grid-cols-1 gap-3.5 auto-rows-fr flex-1';
                      if (len === 2) {
                        return 'grid grid-cols-1 @[480px]:grid-cols-2 gap-3.5 auto-rows-fr flex-1';
                      }
                      if (len === 3) {
                        return 'grid grid-cols-1 @[480px]:grid-cols-2 @[740px]:grid-cols-3 gap-3.5 auto-rows-fr flex-1';
                      }
                      return 'grid grid-cols-1 @[480px]:grid-cols-2 @[740px]:grid-cols-3 @[1000px]:grid-cols-4 gap-3.5 auto-rows-fr flex-1';
                    };
                    return (
                      <div className="grid grid-cols-1 @[480px]:grid-cols-2 @[740px]:grid-cols-3 @[1000px]:grid-cols-4 grid-flow-dense gap-x-3.5 gap-y-5 items-stretch">
                        {sections.map((section) => (
                          <div
                            key={section.key}
                            className={`${getSectionSpanClass(section.dirs.length)} flex flex-col gap-2.5 min-w-0`}
                          >
                            {section.title && (
                              <h3 className="text-xs font-medium text-slate-600 dark:text-zinc-400 truncate shrink-0">
                                {section.title}
                              </h3>
                            )}
                            <div className={getSectionInnerGridClass(section.dirs.length)}>
                              {section.dirs.map(renderFolderCard)}
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })()
                ) : visibleFolders.length > 0 ? (
                  <div className="grid grid-cols-1 @[480px]:grid-cols-2 @[740px]:grid-cols-3 @[1000px]:grid-cols-4 gap-3.5 auto-rows-fr">
                    {visibleFolders.map(renderFolderCard)}
                  </div>
                ) : null}

                {showBrokerFloorStack && visibleUnits.length > 0 && renderStackingElevation()}

                {((!showBrokerFloorStack && visibleUnits.length > 0) ||
                  (scope === 'broker' && visibleProperties.length > 0)) && (
                  <div className="grid grid-cols-1 @[480px]:grid-cols-2 @[740px]:grid-cols-3 @[1000px]:grid-cols-4 gap-3.5 auto-rows-fr">
                    {!showBrokerFloorStack && visibleUnits.map(renderUnitCard)}
                    {scope === 'broker' && visibleProperties.map(renderPropertyCard)}
                  </div>
                )}
              </div>
            ) : (
              /* Desktop Finder Icons View */
              <div className="grid grid-cols-1 @[480px]:grid-cols-2 @[740px]:grid-cols-3 @[1000px]:grid-cols-4 gap-3.5 auto-rows-fr">
                {visibleFolders.map(renderFolderCard)}
                {visibleUnits.map(renderUnitCard)}
                {scope === 'broker' && visibleProperties.map(renderPropertyCard)}
              </div>
            )}
          </div>

          {/* Floating Bottom Selection Action Bar (zero vertical shift on click) */}
          {selectedKeys.length > 0 && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100%-2rem)] rounded-xl border border-slate-200/90 dark:border-white/15 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-xl shadow-lg px-3.5 py-2 flex flex-wrap items-center gap-2"
            >
              <span className="text-xs font-medium text-slate-800 dark:text-zinc-200 tabular-nums pr-1">
                {selectedKeys.length} selected
              </span>
              {inspectorSelection && (
                <button
                  type="button"
                  onClick={() => setInspectorOpen((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    inspectorOpen
                      ? 'border-slate-900 dark:border-white bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                      : 'border-slate-200/80 dark:border-white/15 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800'
                  }`}
                >
                  <PanelRight className="w-3.5 h-3.5" />
                  {inspectorOpen ? 'Hide Details' : 'Details'}
                </button>
              )}
              {selectedKeys.length === 1 && (
                <button
                  type="button"
                  onClick={() => handleEditKey(selectedKeys[0])}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200/80 dark:border-white/15 bg-white dark:bg-zinc-900 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit
                </button>
              )}
              {(selectedUnitIds.length > 0 ||
                selectedPropertyIds.length > 0 ||
                (selectedFolderIds.length === 1 && selectedKeys.length === 1)) && (
                <button
                  type="button"
                  disabled={creatingShortlist}
                  onClick={() => void handleShareSelection()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  {selectedFolderIds.length === 1 && selectedKeys.length === 1
                    ? 'Share Folder'
                    : 'Share Shortlist'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setMoveModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200/80 dark:border-white/15 bg-white dark:bg-zinc-900 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <FolderInput className="w-3.5 h-3.5" />
                Move
              </button>
              <button
                type="button"
                onClick={() =>
                  void handleToggleVisibility({
                    folderIds: selectedFolderIds,
                    unitIds: selectedUnitIds,
                    propertyIds: selectedPropertyIds,
                    isPublicHidden: anySelectedVisible
                  })
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200/80 dark:border-white/15 bg-white dark:bg-zinc-900 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                {anySelectedVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {anySelectedVisible ? 'Hide Public' : 'Show Public'}
              </button>
              <button
                type="button"
                onClick={requestDeleteSelection}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-white dark:bg-zinc-900 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
              <button
                type="button"
                onClick={clearSelection}
                className="px-2 py-1 rounded-lg text-xs text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 cursor-pointer"
              >
                Clear
              </button>
            </div>
          )}

          {/* Developer OS Right Preview Inspector Overlay Drawer */}
          {scope === 'developer' && inspectorOpen && inspectorSelection && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute inset-y-0 right-0 z-30 w-full sm:w-80 lg:w-88 bg-white/98 dark:bg-[#17181E]/98 backdrop-blur-xl border-l border-slate-200/90 dark:border-white/10 shadow-[-12px_0_32px_rgba(15,23,42,0.12)] dark:shadow-[-12px_0_36px_rgba(0,0,0,0.45)]"
            >
              <ExplorerInspectorPane
                scope={scope}
                selected={inspectorSelection}
                unmaskedProperties={unmaskedProperties}
                onToggleMaskProperty={(id) =>
                  setUnmaskedProperties((prev) => ({ ...prev, [id]: !prev[id] }))
                }
                onClose={() => setInspectorOpen(false)}
                onOpenFolder={(dir) => navigateToFolder(dir._id)}
                onShareFolder={(dir) => setShareDirectory(dir)}
                onShareSingleLink={handleShareSingleLink}
                onToggleVisibility={(payload) => void handleToggleVisibility(payload)}
                onOpenMove={() => setMoveModalOpen(true)}
                onEditProject={(proj) => {
                  setEditingProject(proj);
                  setProjectModalOpen(true);
                }}
                onEditFolder={(dir) => {
                  setEditingFolder(dir);
                  setFolderModalOpen(true);
                }}
                onDeleteFolder={requestDeleteFolder}
                onOpenCostSheet={(unit) => setCostSheetUnit(unit)}
                onOpenHoldStatus={(unit) => setHoldStatusUnit(unit)}
                onEditUnit={(unit) => {
                  setEditingUnit(unit);
                  setEditingProperty(null);
                  setItemModalKind('unit');
                  setItemModalOpen(true);
                }}
                onDeleteUnit={requestDeleteUnit}
                onEditProperty={(prop) => {
                  setEditingUnit(null);
                  setEditingProperty(prop);
                  setItemModalKind('property');
                  setItemModalOpen(true);
                }}
                onDeleteProperty={requestDeleteProperty}
                onOpenBrochure={onOpenBrochure}
                onBulkGenerateMandate={(m) => setBulkMandateTarget(m)}
                onCreateDealFromUnit={undefined}
                onOpenDeals={onOpenDeals}
                isCollectionView={activeFolder?.kind === 'collection'}
                onRemoveFromShortlist={(payload) => void handleRemoveFromShortlist(payload)}
                shareQuery={
                  inspectorSelection.kind === 'unit'
                    ? getShareQueryForItem(inspectorSelection.unit.folderId, inspectorSelection.unit.projectId)
                    : inspectorSelection.kind === 'property'
                      ? getShareQueryForItem(inspectorSelection.property.folderId)
                      : ''
                }
              />
            </div>
          )}
        </div>
            </div>
      </div>

      {/* Channel Partner OS Adaptive Right Split / Floating / Paged Drawer */}
      {scope === 'broker' && (
        <BrokerSplitInspector
          isOpen={isBrokerDrawerOpen}
          panelKey={brokerPanelKey}
          onClose={closeBrokerDrawer}
          ariaLabel="Channel Partner Properties Drawer"
          surface="slate"
          size={activeBrokerDrawerMode === 'item' ? 'wide' : 'standard'}
        >
          {activeBrokerDrawerMode === 'create_deal' && createDealTarget && (
            <BrokerCreateDealFormPanel
              unit={createDealTarget.unit}
              property={createDealTarget.property}
              mandate={
                createDealTarget.unit
                  ? mandateByProjectId[createDealTarget.unit.projectId]
                  : undefined
              }
              leads={leads}
              staffList={staffList}
              onClose={() => setCreateDealTarget(null)}
              onCreated={async () => {
                await fetchExplorerData();
                onDealCreated?.();
              }}
              showToast={showToast}
            />
          )}
          {activeBrokerDrawerMode === 'book_visit' && bookVisitTarget && (
            <BrokerBookVisitFormPanel
              targetTitle={bookVisitTarget.targetTitle}
              initialBuyerName={bookVisitTarget.buyerName}
              initialBuyerPhone={bookVisitTarget.buyerPhone}
              leads={leads}
              staffList={staffList}
              onClose={() => setBookVisitTarget(null)}
              showToast={showToast}
            />
          )}
          {activeBrokerDrawerMode === 'item' && (
            <BrokerItemFormPanel
              itemKind={itemModalKind}
              activeCategory={activeCategory}
              activeFolder={activeFolder}
              projects={projects}
              directories={directories}
              reSettings={reSettings}
              editingUnit={editingUnit}
              editingProperty={editingProperty}
              onClose={() => {
                setItemModalOpen(false);
                setEditingUnit(null);
                setEditingProperty(null);
              }}
              onSaved={fetchExplorerData}
              showToast={showToast}
            />
          )}
          {activeBrokerDrawerMode === 'mandate' && (
            <BrokerMandateFormPanel
              onClose={() => setMandateModalOpen(false)}
              onSaved={fetchExplorerData}
              showToast={showToast}
            />
          )}
          {activeBrokerDrawerMode === 'bulk' && bulkMandateTarget && (
            <BrokerBulkUnitsFormPanel
              mandate={bulkMandateTarget}
              defaultTower={activeFolder?.kind === 'tower' ? activeFolder.name : undefined}
              onClose={() => setBulkMandateTarget(null)}
              onSaved={fetchExplorerData}
              showToast={showToast}
            />
          )}
          {activeBrokerDrawerMode === 'folder' && (
            <BrokerFolderFormPanel
              parentId={currentFolderId}
              defaultCategory={activeCategory}
              editingFolder={editingFolder}
              onClose={() => {
                setFolderModalOpen(false);
                setEditingFolder(null);
              }}
              onSaved={fetchExplorerData}
              showToast={showToast}
            />
          )}
          {activeBrokerDrawerMode === 'hold' && holdStatusUnit && (
            <BrokerHoldStatusFormPanel
              unit={holdStatusUnit}
              onClose={() => setHoldStatusUnit(null)}
              onUpdated={fetchExplorerData}
              showToast={showToast}
            />
          )}
          {activeBrokerDrawerMode === 'move' && (
            <BrokerMoveItemsPanel
              directories={directories}
              selectedFolderIds={selectedFolderIds}
              selectedUnitIds={selectedUnitIds}
              selectedPropertyIds={selectedPropertyIds}
              onClose={() => setMoveModalOpen(false)}
              onMoved={async () => {
                clearSelection();
                await fetchExplorerData();
              }}
              showToast={showToast}
            />
          )}
          {activeBrokerDrawerMode === 'preview' && inspectorSelection && (
            <div onClick={(e) => e.stopPropagation()} className="flex-1 min-h-0 flex flex-col">
              <ExplorerInspectorPane
                scope="broker"
                selected={inspectorSelection}
                unmaskedProperties={unmaskedProperties}
                onToggleMaskProperty={(id) =>
                  setUnmaskedProperties((prev) => ({ ...prev, [id]: !prev[id] }))
                }
                onClose={() => setInspectorOpen(false)}
                onOpenFolder={(dir) => navigateToFolder(dir._id)}
                onShareFolder={(dir) => setShareDirectory(dir)}
                onShareSingleLink={handleShareSingleLink}
                onToggleVisibility={(payload) => void handleToggleVisibility(payload)}
                onOpenMove={() => setMoveModalOpen(true)}
                onEditProject={(proj) => {
                  setEditingProject(proj);
                  setProjectModalOpen(true);
                }}
                onEditFolder={(dir) => {
                  setEditingFolder(dir);
                  setFolderModalOpen(true);
                }}
                onDeleteFolder={requestDeleteFolder}
                onOpenCostSheet={(unit) => setCostSheetUnit(unit)}
                onOpenHoldStatus={(unit) => setHoldStatusUnit(unit)}
                onEditUnit={(unit) => {
                  setEditingUnit(unit);
                  setEditingProperty(null);
                  setItemModalKind('unit');
                  setItemModalOpen(true);
                }}
                onDeleteUnit={requestDeleteUnit}
                onEditProperty={(prop) => {
                  setEditingUnit(null);
                  setEditingProperty(prop);
                  setItemModalKind('property');
                  setItemModalOpen(true);
                }}
                onDeleteProperty={requestDeleteProperty}
                onOpenBrochure={onOpenBrochure}
                onBulkGenerateMandate={(m) => setBulkMandateTarget(m)}
                onCreateDealFromUnit={(u) => handleCreateDealFromUnit(u)}
                onCreateDealFromProperty={(prop) => setCreateDealTarget({ property: prop })}
                onBookSiteVisit={(payload) => setBookVisitTarget(payload)}
                onSendWhatsAppPitch={sendWhatsAppPitch}
                onCopyWhatsAppPitch={copyWhatsAppPitch}
                matchedLeads={matchedLeadsForSelection}
                onOpenDeals={onOpenDeals}
                isCollectionView={activeFolder?.kind === 'collection'}
                onRemoveFromShortlist={(payload) => void handleRemoveFromShortlist(payload)}
                shareQuery={
                  inspectorSelection.kind === 'unit'
                    ? getShareQueryForItem(inspectorSelection.unit.folderId, inspectorSelection.unit.projectId)
                    : inspectorSelection.kind === 'property'
                      ? getShareQueryForItem(inspectorSelection.property.folderId)
                      : ''
                }
              />
            </div>
          )}
        </BrokerSplitInspector>
      )}
        </div>

      {/* Right-Click Context Menu Portal */}
      {typeof document !== 'undefined' &&
        contextMenu &&
        createPortal(
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ left: contextMenu.x, top: contextMenu.y }}
            className="fixed z-50 w-52 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-zinc-900 shadow-xl py-1.5 text-xs"
          >
            {contextMenu.key.startsWith('dir:') &&
              (() => {
                const dir = dirMap[contextMenu.key.slice(4)];
                if (!dir) return null;
                const proj =
                  (dir.projectId && projectMap[dir.projectId]) ||
                  (dir.projectCode && projectMap[dir.projectCode]) ||
                  undefined;
                const mandate =
                  (dir.projectId && mandateByProjectId[dir.projectId]) ||
                  (dir.projectCode && mandateByProjectId[dir.projectCode]) ||
                  undefined;
                return (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        navigateToFolder(dir._id);
                        setContextMenu(null);
                      }}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <Folder className="w-3.5 h-3.5" /> Open Folder
                    </button>
                    <button
                      type="button"
                      onClick={() => openPreviewForKey(`dir:${dir._id}`)}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <PanelRight className="w-3.5 h-3.5" /> Quick View
                    </button>
                    {scope === 'broker' && mandate && (
                      <button
                        type="button"
                        onClick={() => {
                          setBulkMandateTarget(mandate);
                          setContextMenu(null);
                        }}
                        className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                      >
                        <Layers className="w-3.5 h-3.5" /> Bulk Generate Units
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setShareDirectory(dir);
                        setContextMenu(null);
                      }}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-emerald-700 dark:text-emerald-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" /> Share Directory Link
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingFolder(dir);
                        setFolderModalOpen(true);
                        setContextMenu(null);
                      }}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Rename / Settings
                    </button>
                    {proj && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingProject(proj);
                          setProjectModalOpen(true);
                          setContextMenu(null);
                        }}
                        className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                      >
                        <Building2 className="w-3.5 h-3.5" /> Edit Master Project
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedKeys([`dir:${dir._id}`]);
                        setMoveModalOpen(true);
                        setContextMenu(null);
                      }}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <FolderInput className="w-3.5 h-3.5" /> Move to...
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void handleToggleVisibility({
                          folderIds: [dir._id],
                          isPublicHidden: !dir.isPublicHidden
                        });
                        setContextMenu(null);
                      }}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                    >
                      {dir.isPublicHidden ? (
                        <Eye className="w-3.5 h-3.5" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5" />
                      )}
                      {dir.isPublicHidden ? 'Show in Public Link' : 'Hide from Public'}
                    </button>
                    <div className="my-1 border-t border-slate-100 dark:border-white/10" />
                    <button
                      type="button"
                      onClick={() => {
                        requestDeleteFolder(dir);
                        setContextMenu(null);
                      }}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  </>
                );
              })()}

            {contextMenu.key.startsWith('unit:') &&
              (() => {
                const unit = unitMap[contextMenu.key.slice(5)];
                if (!unit) return null;
                return (
                  <>
                    <button
                      type="button"
                      onClick={() => openPreviewForKey(`unit:${unit._id}`)}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <PanelRight className="w-3.5 h-3.5" /> Quick View
                    </button>
                    {scope === 'broker' && (
                      <button
                        type="button"
                        onClick={() => {
                          void handleCreateDealFromUnit(unit);
                          setContextMenu(null);
                        }}
                        className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-emerald-700 dark:text-emerald-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                      >
                        <FileCheck className="w-3.5 h-3.5" /> Create Booking Deal
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setCostSheetUnit(unit);
                        setContextMenu(null);
                      }}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <Calculator className="w-3.5 h-3.5" /> Open Cost Sheet
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setHoldStatusUnit(unit);
                        setContextMenu(null);
                      }}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5" /> Booking & Hold Status
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const slugOrId = unit.slug || unit.unitNumber;
                        const projSegment = unit.projectSlug || unit.projectId;
                        const shareQ = getShareQueryForItem(unit.folderId, unit.projectId);
                        handleShareSingleLink(
                          `/p/${encodeURIComponent(projSegment)}/${encodeURIComponent(slugOrId)}${shareQ}`
                        );
                        setContextMenu(null);
                      }}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-emerald-700 dark:text-emerald-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" /> Copy Public Unit Link
                    </button>
                    <a
                      href={`/${scope === 'broker' ? 'broker' : 'developer'}/vastu?mode=analysis&unitId=${encodeURIComponent(unit._id)}`}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10"
                    >
                      <Compass className="w-3.5 h-3.5" /> Vastu Geometry Audit
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingUnit(unit);
                        setEditingProperty(null);
                        setItemModalKind('unit');
                        setItemModalOpen(true);
                        setContextMenu(null);
                      }}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Edit Unit Details
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedKeys([`unit:${unit._id}`]);
                        setMoveModalOpen(true);
                        setContextMenu(null);
                      }}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <FolderInput className="w-3.5 h-3.5" /> Move to Folder...
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void handleToggleVisibility({
                          unitIds: [unit._id],
                          isPublicHidden: !unit.isPublicHidden
                        });
                        setContextMenu(null);
                      }}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                    >
                      {unit.isPublicHidden ? (
                        <Eye className="w-3.5 h-3.5" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5" />
                      )}
                      {unit.isPublicHidden ? 'Show in Public' : 'Hide from Public'}
                    </button>
                    <div className="my-1 border-t border-slate-100 dark:border-white/10" />
                    {activeFolder?.kind === 'collection' && (
                      <button
                        type="button"
                        onClick={() => {
                          void handleRemoveFromShortlist({ unitIds: [unit._id] });
                          setContextMenu(null);
                        }}
                        className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                      >
                        <FolderInput className="w-3.5 h-3.5" /> Remove from Shortlist
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        requestDeleteUnit(unit);
                        setContextMenu(null);
                      }}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete Unit
                    </button>
                  </>
                );
              })()}

            {contextMenu.key.startsWith('prop:') &&
              (() => {
                const prop = propertyMap[contextMenu.key.slice(5)];
                if (!prop) return null;
                return (
                  <>
                    <button
                      type="button"
                      onClick={() => openPreviewForKey(`prop:${prop._id}`)}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <PanelRight className="w-3.5 h-3.5" /> Preview Details
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingUnit(null);
                        setEditingProperty(prop);
                        setItemModalOpen(true);
                        setContextMenu(null);
                      }}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Edit Property Details
                    </button>
                    {onOpenBrochure && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenBrochure(prop);
                          setContextMenu(null);
                        }}
                        className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" /> Auto-Branded Brochure
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const shareQ = getShareQueryForItem(prop.folderId);
                        handleShareSingleLink(
                          `/p/property/${encodeURIComponent(prop.propertyCode || prop._id)}${shareQ}`
                        );
                        setContextMenu(null);
                      }}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-emerald-700 dark:text-emerald-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" /> Copy Public Link
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedKeys([`prop:${prop._id}`]);
                        setMoveModalOpen(true);
                        setContextMenu(null);
                      }}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <FolderInput className="w-3.5 h-3.5" /> Move to Folder...
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void handleToggleVisibility({
                          propertyIds: [prop._id],
                          isPublicHidden: !prop.isPublicHidden
                        });
                        setContextMenu(null);
                      }}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                    >
                      {prop.isPublicHidden ? (
                        <Eye className="w-3.5 h-3.5" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5" />
                      )}
                      {prop.isPublicHidden ? 'Show in Public' : 'Hide from Public'}
                    </button>
                    <div className="my-1 border-t border-slate-100 dark:border-white/10" />
                    {activeFolder?.kind === 'collection' && (
                      <button
                        type="button"
                        onClick={() => {
                          void handleRemoveFromShortlist({ propertyIds: [prop._id] });
                          setContextMenu(null);
                        }}
                        className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                      >
                        <FolderInput className="w-3.5 h-3.5" /> Remove from Shortlist
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        requestDeleteProperty(prop);
                        setContextMenu(null);
                      }}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete Property
                    </button>
                  </>
                );
              })()}
          </div>,
          document.body
        )}

      {/* Modals (Developer OS forms stay centered modals; Channel Partner OS runs in right adaptive drawer) */}
      {scope === 'developer' && (
        <>
          <FolderFormModal
            open={folderModalOpen}
            scope={scope}
            parentId={currentFolderId}
            defaultCategory={activeCategory}
            editingFolder={editingFolder}
            onClose={() => {
              setFolderModalOpen(false);
              setEditingFolder(null);
            }}
            onSaved={fetchExplorerData}
            showToast={showToast}
          />

          <ItemFormModal
            open={itemModalOpen}
            scope={scope}
            itemKind={itemModalKind}
            activeCategory={activeCategory}
            activeFolder={activeFolder}
            projects={projects}
            directories={directories}
            reSettings={reSettings}
            editingUnit={editingUnit}
            editingProperty={editingProperty}
            onClose={() => {
              setItemModalOpen(false);
              setEditingUnit(null);
              setEditingProperty(null);
            }}
            onSaved={fetchExplorerData}
            showToast={showToast}
          />

          <MoveItemsModal
            open={moveModalOpen}
            directories={directories}
            selectedFolderIds={selectedFolderIds}
            selectedUnitIds={selectedUnitIds}
            selectedPropertyIds={selectedPropertyIds}
            onClose={() => setMoveModalOpen(false)}
            onMoved={async () => {
              clearSelection();
              await fetchExplorerData();
            }}
            showToast={showToast}
          />

          <UnitHoldStatusModal
            unit={holdStatusUnit}
            onClose={() => setHoldStatusUnit(null)}
            onUpdated={fetchExplorerData}
            showToast={showToast}
          />
        </>
      )}

      <ProjectFormModal
        open={projectModalOpen}
        editingProject={editingProject}
        onClose={() => {
          setProjectModalOpen(false);
          setEditingProject(null);
        }}
        onSaved={fetchExplorerData}
        showToast={showToast}
      />

      <DirectoryShareModal
        open={Boolean(shareDirectory)}
        directory={shareDirectory}
        onClose={() => setShareDirectory(null)}
        onUpdated={(updatedDir) => {
          setDirectories((prev) => prev.map((d) => (d._id === updatedDir._id ? updatedDir : d)));
          setShareDirectory(updatedDir);
        }}
      />

      <UnitCostSheetModal
        unit={costSheetUnit}
        projects={projects}
        reSettings={reSettings}
        onClose={() => setCostSheetUnit(null)}
        showToast={showToast}
      />

      <FeasibilityModal open={feasibilityOpen} onClose={() => setFeasibilityOpen(false)} />

      <ReConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        confirmLabel={confirmState?.confirmLabel || 'Confirm'}
        destructive
        loading={confirmLoading}
        anchorEl={confirmState?.anchorEl ?? null}
        anchorRect={confirmState?.anchorRect ?? null}
        onCancel={() => setConfirmState(null)}
        onConfirm={async () => {
          if (!confirmState) return;
          try {
            setConfirmLoading(true);
            await confirmState.onConfirm();
            setConfirmState(null);
          } catch (err) {
            showToast(err instanceof Error ? err.message : 'Action failed', 'error');
          } finally {
            setConfirmLoading(false);
          }
        }}
      />

      <ReToastBanner toast={toast} onClose={clearToast} />
      </div>
    </MotionConfig>
  );
};
