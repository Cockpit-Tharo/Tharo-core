'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Briefcase,
  Building2,
  Calculator,
  ChevronLeft,
  ChevronRight,
  Columns,
  Compass,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  Folder,
  FolderInput,
  FolderPlus,
  Home,
  LayoutGrid,
  List,
  Lock,
  PanelRight,
  Plus,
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
  DirectoryCategory,
  DirectoryScope,
  PublicShareDefaults,
  RealEstateDirectory,
  RealEstateProject,
  RealEstateProperty,
  RealEstateSettings,
  RealEstateUnit
} from '@/types/realEstate';
import { DirectoryShareModal } from './DirectoryShareModal';
import { ExplorerInspectorPane } from './ExplorerInspectorPane';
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
  onOpenWhatsAppParser?: () => void;
  onOpenBrochure?: (property: RealEstateProperty) => void;
}

type LayoutMode = 'icons' | 'list' | 'stacking';
type CategoryFilter = 'all' | DirectoryCategory;

interface DirectoryTreeResponse {
  success: boolean;
  scope: DirectoryScope;
  directories: RealEstateDirectory[];
  projects: RealEstateProject[];
  units?: RealEstateUnit[];
  properties?: RealEstateProperty[];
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
    return 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20';
  }
  if (status === 'Booked' || status === 'Sold' || status === 'Rented') {
    return 'bg-slate-500/12 text-slate-700 dark:text-zinc-300 border-slate-400/25';
  }
  return 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20';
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

export const DesktopFolderExplorer: React.FC<DesktopFolderExplorerProps> = ({
  scope,
  initialFlatMode = false,
  onOpenWhatsAppParser,
  onOpenBrochure
}) => {
  const { toast, showToast, clearToast } = useReToast();

  // Remote state
  const [directories, setDirectories] = useState<RealEstateDirectory[]>([]);
  const [projects, setProjects] = useState<RealEstateProject[]>([]);
  const [units, setUnits] = useState<RealEstateUnit[]>([]);
  const [properties, setProperties] = useState<RealEstateProperty[]>([]);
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
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('icons');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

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
      const [treeRes, settingsRes] = await Promise.all([
        apiClient<DirectoryTreeResponse>(`/api/real-estate/directories?scope=${scope}`),
        apiClient<{ success: boolean; settings: RealEstateSettings }>('/api/real-estate/settings').catch(
          () => null
        )
      ]);
      if (treeRes?.success) {
        setDirectories(treeRes.directories || []);
        setProjects(treeRes.projects || []);
        setUnits(treeRes.units || []);
        setProperties(treeRes.properties || []);
      }
      if (settingsRes?.success && settingsRes.settings) {
        setReSettings(settingsRes.settings);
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
        setItemModalOpen(true);
      } else if (reopenPropId && propertyMap[reopenPropId]) {
        const targetProp = propertyMap[reopenPropId];
        setSelectedKeys([`prop:${targetProp._id}`]);
        setInspectorKey(`prop:${targetProp._id}`);
        setInspectorOpen(true);
        setEditingProperty(targetProp);
        setEditingUnit(null);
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
        const linkedCount =
          scope === 'developer'
            ? (dir.linkedUnitIds || []).filter((id) => Boolean(unitMap[id])).length
            : (dir.linkedPropertyIds || []).filter((id) => Boolean(propertyMap[id])).length;
        return subCount + linkedCount;
      }
      if (scope === 'developer') {
        const directUnits = units.filter((u) => {
          if (u.folderId) return u.folderId === dir._id;
          return dir.kind === 'project_root' && (u.projectId === dir.projectCode || u.projectId === dir.projectId);
        }).length;
        return subCount + directUnits;
      }
      const directProps = properties.filter((p) => p.folderId === dir._id).length;
      return subCount + directProps;
    },
    [directories, scope, units, properties, unitMap, propertyMap]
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
      return (
        u.unitNumber.toLowerCase().includes(queryLower) ||
        u.projectName.toLowerCase().includes(queryLower) ||
        u.tower.toLowerCase().includes(queryLower) ||
        u.unitType.toLowerCase().includes(queryLower) ||
        (u.surveyNumber || '').toLowerCase().includes(queryLower) ||
        u.status.toLowerCase().includes(queryLower)
      );
    },
    [queryLower]
  );

  const matchesPropertyQuery = useCallback(
    (p: RealEstateProperty) => {
      if (!queryLower) return true;
      return (
        p.title.toLowerCase().includes(queryLower) ||
        p.propertyCode.toLowerCase().includes(queryLower) ||
        p.city.toLowerCase().includes(queryLower) ||
        p.community.toLowerCase().includes(queryLower) ||
        p.propertyType.toLowerCase().includes(queryLower) ||
        (p.surveyNumber || '').toLowerCase().includes(queryLower) ||
        p.status.toLowerCase().includes(queryLower)
      );
    },
    [queryLower]
  );

  const visibleFolders = useMemo(() => {
    if (flatMode) return [];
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
  }, [flatMode, directories, categoryFilter, queryLower, descendantFolderIds, currentFolderId]);

  const visibleUnits = useMemo(() => {
    if (scope !== 'developer') return [];
    const base = units.filter((u) => {
      if (categoryFilter !== 'all' && getUnitCategory(u) !== categoryFilter) return false;
      if (flatMode) return matchesUnitQuery(u);

      if (activeFolder?.kind === 'collection') {
        const linked = new Set(activeFolder.linkedUnitIds || []);
        return linked.has(u._id) && matchesUnitQuery(u);
      }

      if (queryLower) {
        if (descendantFolderIds) {
          const inBranch =
            (u.folderId && descendantFolderIds.has(u.folderId)) ||
            (!u.folderId &&
              activeFolder?.kind === 'project_root' &&
              (u.projectId === activeFolder.projectCode || u.projectId === activeFolder.projectId));
          return inBranch && matchesUnitQuery(u);
        }
        return matchesUnitQuery(u);
      }

      if (!currentFolderId) {
        // Show orphan units not mapped to any directory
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
    scope,
    units,
    categoryFilter,
    getUnitCategory,
    flatMode,
    matchesUnitQuery,
    activeFolder,
    queryLower,
    descendantFolderIds,
    currentFolderId,
    directories
  ]);

  const visibleProperties = useMemo(() => {
    if (scope !== 'broker') return [];
    const base = properties.filter((p) => {
      if (categoryFilter !== 'all' && getPropertyCategory(p) !== categoryFilter) return false;
      if (flatMode) return matchesPropertyQuery(p);

      if (activeFolder?.kind === 'collection') {
        const linked = new Set(activeFolder.linkedPropertyIds || []);
        return linked.has(p._id) && matchesPropertyQuery(p);
      }

      if (queryLower) {
        if (descendantFolderIds) {
          return Boolean(p.folderId && descendantFolderIds.has(p.folderId)) && matchesPropertyQuery(p);
        }
        return matchesPropertyQuery(p);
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
    flatMode,
    matchesPropertyQuery,
    activeFolder,
    queryLower,
    descendantFolderIds,
    currentFolderId
  ]);

  const orderedVisibleKeys = useMemo(() => {
    const keys = visibleFolders.map((d) => `dir:${d._id}`);
    if (scope === 'developer') {
      for (const u of visibleUnits) keys.push(`unit:${u._id}`);
    } else {
      for (const p of visibleProperties) keys.push(`prop:${p._id}`);
    }
    return keys;
  }, [visibleFolders, scope, visibleUnits, visibleProperties]);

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
        setItemModalOpen(true);
        return;
      }
      if (key.startsWith('prop:')) {
        const prop = propertyMap[key.slice(5)];
        if (!prop) return;
        setEditingUnit(null);
        setEditingProperty(prop);
        setItemModalOpen(true);
      }
    },
    [dirMap, projectMap, unitMap, propertyMap]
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
      return {
        kind: 'folder' as const,
        directory,
        project,
        childCount: getFolderItemCount(directory)
      };
    }
    if (inspectorKey.startsWith('unit:')) {
      const unit = unitMap[inspectorKey.slice(5)];
      if (!unit) return null;
      return { kind: 'unit' as const, unit };
    }
    if (inspectorKey.startsWith('prop:')) {
      const property = propertyMap[inspectorKey.slice(5)];
      if (!property) return null;
      return { kind: 'property' as const, property };
    }
    return null;
  }, [inspectorKey, dirMap, projectMap, getFolderItemCount, unitMap, propertyMap]);

  // Developer Stacking View Grouping (Tower -> Descending Floors -> Units)
  const stackingGroups = useMemo(() => {
    if (scope !== 'developer' || layoutMode !== 'stacking') return [];
    const byTower = new Map<string, Map<number, RealEstateUnit[]>>();
    for (const u of visibleUnits) {
      const towerName = u.tower || 'Wing A';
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
  }, [scope, layoutMode, visibleUnits]);

  const totalVisibleCount =
    visibleFolders.length + (scope === 'developer' ? visibleUnits.length : visibleProperties.length);

  const windowTitle = flatMode
    ? scope === 'developer'
      ? 'All Units'
      : 'All Properties'
    : activeFolder
      ? activeFolder.name
      : scope === 'developer'
        ? 'Projects & Units'
        : 'Properties & Shortlists';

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

  return (
    <div className="space-y-4">
      {/* Main Finder Shell */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-zinc-900/75 backdrop-blur-xl shadow-sm overflow-hidden">
        {/* Top Toolbar Row */}
        <div className="px-4 py-3 border-b border-slate-200/70 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
          {/* Left: History Navigation & Active Folder Title */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="inline-flex items-center rounded-lg border border-slate-200/80 dark:border-white/10 bg-slate-50/90 dark:bg-zinc-950/60 p-0.5">
              <button
                type="button"
                onClick={goBack}
                disabled={!canGoBack}
                title="Back"
                className="p-1.5 rounded-md text-slate-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-800 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={goForward}
                disabled={!canGoForward}
                title="Forward"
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
            {/* Folders vs Flat Toggle */}
            <div className="inline-flex items-center rounded-lg border border-slate-200/80 dark:border-white/10 bg-slate-100/80 dark:bg-zinc-950/60 p-0.5">
              <button
                type="button"
                onClick={() => {
                  setFlatMode(false);
                  if (layoutMode === 'stacking') setLayoutMode('icons');
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  !flatMode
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
                  flatMode
                    ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs'
                    : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
                }`}
              >
                {scope === 'developer' ? 'All Units' : 'All Properties'}
              </button>
            </div>

            {/* Layout Switcher */}
            <div className="inline-flex items-center rounded-lg border border-slate-200/80 dark:border-white/10 bg-slate-100/80 dark:bg-zinc-950/60 p-0.5">
              <button
                type="button"
                onClick={() => setLayoutMode('icons')}
                title="Icons View"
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
                title="List View"
                className={`px-2 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${
                  layoutMode === 'list'
                    ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs'
                    : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">List</span>
              </button>
              {scope === 'developer' && (
                <button
                  type="button"
                  onClick={() => setLayoutMode('stacking')}
                  title="Stacking View"
                  className={`px-2 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${
                    layoutMode === 'stacking'
                      ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs'
                      : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
                  }`}
                >
                  <Columns className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Stacking</span>
                </button>
              )}
            </div>

            {/* Preview Inspector Drawer Toggle */}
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
              title="Toggle Preview Panel (Space)"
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

            {scope === 'developer' ? (
              <>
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
                    setItemModalOpen(true);
                  }}
                  className={RE_BTN_PRIMARY}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Unit
                </button>
              </>
            ) : (
              <>
                {onOpenWhatsAppParser && (
                  <button
                    type="button"
                    onClick={onOpenWhatsAppParser}
                    className={RE_BTN_SECONDARY}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Parse WhatsApp
                  </button>
                )}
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
                    setEditingUnit(null);
                    setEditingProperty(null);
                    setItemModalOpen(true);
                  }}
                  className={RE_BTN_PRIMARY}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Property
                </button>
              </>
            )}
          </div>
        </div>

        {/* Sub-Toolbar: Breadcrumbs, Category Filter & Search */}
        <div className="px-4 py-2.5 border-b border-slate-200/60 dark:border-white/[0.06] bg-slate-50/60 dark:bg-zinc-950/35 flex flex-wrap items-center justify-between gap-3">
          {/* Interactive Breadcrumbs (Drop Targets) */}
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
                  {scope === 'developer' ? 'All Units' : 'All Properties'}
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

          {/* Category Filter + Search */}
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
                placeholder={
                  scope === 'developer'
                    ? 'Search folders, units, survey no...'
                    : 'Search folders, locations, survey no...'
                }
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

        {/* Main Workspace Canvas + Non-Shifting Overlay Drawers */}
        <div className="relative min-h-[540px]">
          {/* Finder Canvas (Full width, never resizes when selecting or opening Preview) */}
          <div
            ref={explorerBodyRef}
            onClick={clearSelection}
            className="w-full min-h-[540px] p-4 pb-20 overflow-y-auto"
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
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingUnit(null);
                        setEditingProperty(null);
                        setItemModalOpen(true);
                      }}
                      className={RE_BTN_PRIMARY}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {scope === 'developer' ? 'Add Unit' : 'Add Property'}
                    </button>
                  </div>
                }
              />
            ) : layoutMode === 'stacking' && scope === 'developer' ? (
              /* Stacking Elevation View (Developer OS) */
              <div className="space-y-5" onClick={(e) => e.stopPropagation()}>
                {visibleUnits.length === 0 ? (
                  <ReEmptyState
                    icon={<Columns className="w-7 h-7 text-slate-400" />}
                    title="No units inside this level"
                    description="Open a project or tower folder, or switch to All Units to view the building stacking grid"
                    action={
                      <button
                        type="button"
                        onClick={() => setFlatMode(true)}
                        className={RE_BTN_SECONDARY}
                      >
                        Show All Units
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
                            <div className="flex-1 flex flex-wrap gap-2">
                              {fl.units.map((unit) => {
                                const key = `unit:${unit._id}`;
                                const isSelected = selectedKeys.includes(key);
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
                                    className={`min-w-[126px] text-left p-2.5 rounded-xl border transition-colors cursor-pointer select-none ${
                                      isSelected
                                        ? 'ring-2 ring-emerald-500 border-emerald-500 bg-emerald-500/8'
                                        : 'border-slate-200/80 dark:border-white/10 bg-white dark:bg-zinc-900 hover:border-slate-300 dark:hover:border-white/20'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-xs font-semibold text-slate-900 dark:text-zinc-100 tabular-nums">
                                        {unit.unitNumber}
                                      </span>
                                      <span
                                        className={`px-1.5 py-0.5 rounded-md border text-[10px] font-medium ${getStatusAccentClass(unit.status)}`}
                                      >
                                        {unit.status}
                                      </span>
                                    </div>
                                    <div className="mt-1 text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                                      {unit.unitType} /{' '}
                                      {formatAreaMetric(
                                        unit.carpetAreaSqFt,
                                        unit.areaUnit,
                                        unit.landAreaValue
                                      )}
                                    </div>
                                    <div className="mt-1 text-xs font-semibold text-slate-800 dark:text-zinc-200 tabular-nums">
                                      {formatCompactMoney(unit.totalAgreementValue, unit.currency)}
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
            ) : layoutMode === 'list' ? (
              /* Table List View */
              <div
                className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/70 dark:bg-zinc-950/35"
                onClick={(e) => e.stopPropagation()}
              >
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200/70 dark:border-white/[0.08] text-slate-500 dark:text-zinc-400">
                      <th className="py-2.5 px-3 font-medium">Name</th>
                      <th className="py-2.5 px-3 font-medium">Category</th>
                      <th className="py-2.5 px-3 font-medium">Specs / Survey</th>
                      <th className="py-2.5 px-3 font-medium">Price</th>
                      <th className="py-2.5 px-3 font-medium">Status & Visibility</th>
                      <th className="py-2.5 px-3 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleFolders.map((dir) => {
                      const key = `dir:${dir._id}`;
                      const isSelected = selectedKeys.includes(key);
                      const isDropOver = dropTargetFolderId === dir._id;
                      const cat = normalizeCategory(dir.category);
                      const proj =
                        (dir.projectId && projectMap[dir.projectId]) ||
                        (dir.projectCode && projectMap[dir.projectCode]) ||
                        undefined;
                      const count = getFolderItemCount(dir);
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
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-2.5">
                              <span
                                className={`p-1.5 rounded-lg border ${getCategoryAccentBg(cat)}`}
                              >
                                {renderCategoryIcon(cat, dir.kind, 'w-4 h-4')}
                              </span>
                              <div>
                                <div className="font-semibold text-slate-900 dark:text-zinc-100">
                                  {dir.name}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                                  {getFolderKindLabel(dir)} {proj ? `/ ${proj.city}` : ''}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-slate-600 dark:text-zinc-300">
                            {getCategoryLabel(cat)}
                          </td>
                          <td className="py-2.5 px-3 text-slate-500 dark:text-zinc-400 tabular-nums">
                            {count} items
                          </td>
                          <td className="py-2.5 px-3 text-slate-500 dark:text-zinc-400">
                            Folder
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-1.5">
                              {dir.isPublicHidden ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-200/80 dark:border-white/10 text-[11px] text-slate-500 dark:text-zinc-400">
                                  <EyeOff className="w-3 h-3" /> Hidden
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-emerald-500/20 bg-emerald-500/8 text-[11px] text-emerald-700 dark:text-emerald-300">
                                  <Eye className="w-3 h-3" /> Public
                                </span>
                              )}
                            </div>
                          </td>
                          <td
                            className="py-2.5 px-3 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setShareDirectory(dir)}
                                title="Share Folder"
                                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-white/10 cursor-pointer"
                              >
                                <Share2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleEditKey(key)}
                                title={dir.kind === 'project_root' ? 'Edit Project' : 'Edit / Rename'}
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
                                title={dir.isPublicHidden ? 'Show in Public' : 'Hide from Public'}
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
                                title="Delete Folder"
                                className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}

                    {scope === 'developer' &&
                      visibleUnits.map((unit) => {
                        const key = `unit:${unit._id}`;
                        const isSelected = selectedKeys.includes(key);
                        const cat = getUnitCategory(unit);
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
                            <td className="py-2.5 px-3">
                              <div className="font-semibold text-slate-900 dark:text-zinc-100 tabular-nums">
                                {unit.unitNumber}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                                {unit.projectName} / {unit.tower} / Fl {unit.floor}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 dark:text-zinc-300">
                              {cat}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 dark:text-zinc-300">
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
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-zinc-100 tabular-nums">
                              {formatCompactMoney(unit.totalAgreementValue, unit.currency)}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`px-2 py-0.5 rounded-md border text-[11px] font-medium ${getStatusAccentClass(unit.status)}`}
                                >
                                  {unit.status}
                                </span>
                                {unit.isPublicHidden && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-slate-200/80 dark:border-white/10 text-[11px] text-slate-500 dark:text-zinc-400">
                                    <EyeOff className="w-3 h-3" /> Hidden
                                  </span>
                                )}
                              </div>
                            </td>
                            <td
                              className="py-2.5 px-3 text-right"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setCostSheetUnit(unit)}
                                  title="Cost Sheet"
                                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-white/10 cursor-pointer"
                                >
                                  <Calculator className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingUnit(unit);
                                    setEditingProperty(null);
                                    setItemModalOpen(true);
                                  }}
                                  title="Edit Unit"
                                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-white/10 cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => requestDeleteUnit(unit, e)}
                                  title="Delete Unit"
                                  className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}

                    {scope === 'broker' &&
                      visibleProperties.map((prop) => {
                        const key = `prop:${prop._id}`;
                        const isSelected = selectedKeys.includes(key);
                        const cat = getPropertyCategory(prop);
                        const isCoBroke = prop.inventoryCategory === 'Co-Broking Network';
                        const isUnmasked = Boolean(unmaskedProperties[prop._id]);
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
                            className={`border-b border-slate-200/50 dark:border-white/[0.05] cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-emerald-500/8'
                                : 'hover:bg-slate-50/90 dark:hover:bg-white/[0.04]'
                            }`}
                          >
                            <td className="py-2.5 px-3">
                              <div className="font-semibold text-slate-900 dark:text-zinc-100">
                                {prop.title}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                                {prop.community}, {prop.city}
                                {isCoBroke && (
                                  <span className="ml-1.5 text-amber-600 dark:text-amber-300">
                                    / Co-Broking {isUnmasked ? '(Owner Revealed)' : '(Masked)'}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 dark:text-zinc-300">
                              {cat}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 dark:text-zinc-300">
                              {cat === 'Agricultural'
                                ? `Survey ${prop.surveyNumber || 'Pending'} / ${formatAreaMetric(
                                    prop.carpetAreaSqFt ?? prop.builtUpAreaSqFt,
                                    prop.areaUnit,
                                    prop.landAreaValue
                                  )} / ${prop.naStatus || 'Agricultural'}`
                                : cat === 'Corporate'
                                  ? `${prop.propertyType} / ${formatAreaMetric(
                                      prop.carpetAreaSqFt ?? prop.builtUpAreaSqFt,
                                      prop.areaUnit,
                                      prop.landAreaValue
                                    )}${prop.camPerSqFt ? ` / CAM Rs.${prop.camPerSqFt}` : ''}`
                                  : `${prop.propertyType} / ${prop.bedrooms}BHK / ${formatAreaMetric(
                                      prop.carpetAreaSqFt ?? prop.builtUpAreaSqFt,
                                      prop.areaUnit,
                                      prop.landAreaValue
                                    )}`}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-zinc-100 tabular-nums">
                              {formatCompactMoney(prop.price, prop.currency)}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`px-2 py-0.5 rounded-md border text-[11px] font-medium ${getStatusAccentClass(prop.status)}`}
                                >
                                  {prop.status}
                                </span>
                                {prop.isPublicHidden && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-slate-200/80 dark:border-white/10 text-[11px] text-slate-500 dark:text-zinc-400">
                                    <EyeOff className="w-3 h-3" /> Hidden
                                  </span>
                                )}
                              </div>
                            </td>
                            <td
                              className="py-2.5 px-3 text-right"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="inline-flex items-center gap-1">
                                {onOpenBrochure && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenBrochure(prop)}
                                    title="Auto-Branded Brochure"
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
                                  title="Edit Property"
                                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-white/10 cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => requestDeleteProperty(prop, e)}
                                  title="Delete Property"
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
            ) : (
              /* Desktop Finder Icons View */
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3.5">
                {visibleFolders.map((dir) => {
                  const key = `dir:${dir._id}`;
                  const isSelected = selectedKeys.includes(key);
                  const isDropOver = dropTargetFolderId === dir._id;
                  const cat = normalizeCategory(dir.category);
                  const proj =
                    (dir.projectId && projectMap[dir.projectId]) ||
                    (dir.projectCode && projectMap[dir.projectCode]) ||
                    undefined;
                  const count = getFolderItemCount(dir);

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
                      className={`group rounded-xl border p-3.5 transition-colors cursor-pointer select-none flex flex-col justify-between gap-3 ${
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
                            title="Preview Details"
                            className="p-1.5 rounded-lg text-slate-500 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                          >
                            <PanelRight className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setShareDirectory(dir)}
                            title="Share Folder Link"
                            className="p-1.5 rounded-lg text-slate-500 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleEditKey(key)}
                            title={dir.kind === 'project_root' ? 'Edit Project' : 'Rename / Settings'}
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
                            title={dir.isPublicHidden ? 'Show in Public' : 'Hide from Public'}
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
                            title={dir.kind === 'project_root' ? 'Delete Project' : 'Delete Folder'}
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100 truncate">
                          {dir.name}
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-zinc-400">
                          <span className="truncate">
                            {getFolderKindLabel(dir)}
                            {proj?.city ? ` / ${proj.city}` : ''}
                          </span>
                          <span className="tabular-nums shrink-0">{count} items</span>
                        </div>
                      </div>

                      {(dir.isPublicHidden || dir.sharePolicy?.isEnabled) && (
                        <div className="pt-2 border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-between gap-2 text-[11px]">
                          {dir.isPublicHidden ? (
                            <span className="inline-flex items-center gap-1 text-slate-500 dark:text-zinc-400">
                              <EyeOff className="w-3 h-3" /> Hidden from Public
                            </span>
                          ) : (
                            <span className="text-emerald-700 dark:text-emerald-300 font-medium">
                              Shareable Link Ready
                            </span>
                          )}
                          <span className="text-slate-400 dark:text-zinc-500">Double-click</span>
                        </div>
                      )}
                    </div>
                  );
                })}

                {scope === 'developer' &&
                  visibleUnits.map((unit) => {
                    const key = `unit:${unit._id}`;
                    const isSelected = selectedKeys.includes(key);
                    const cat = getUnitCategory(unit);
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
                        className={`group rounded-xl border p-3.5 transition-colors cursor-pointer select-none flex flex-col justify-between gap-2.5 ${
                          isSelected
                            ? 'border-emerald-500 bg-emerald-500/8 ring-2 ring-emerald-500/35'
                            : 'border-slate-200/80 dark:border-white/10 bg-white dark:bg-zinc-900/90 hover:border-slate-300 dark:hover:border-white/20'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100 tabular-nums">
                              {unit.unitNumber}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate max-w-[160px]">
                              {unit.tower} / Floor {unit.floor}
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[11px] font-medium shrink-0 ${getStatusAccentClass(unit.status)}`}
                          >
                            {unit.status}
                          </span>
                        </div>

                        <div className="space-y-1 text-xs text-slate-600 dark:text-zinc-300">
                          <div className="font-medium truncate">
                            {unit.unitType} /{' '}
                            {formatAreaMetric(
                              unit.carpetAreaSqFt,
                              unit.areaUnit,
                              unit.landAreaValue
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                            {cat === 'Agricultural'
                              ? `Survey ${unit.surveyNumber || 'Pending'} / ${unit.naStatus || 'Agricultural'}`
                              : cat === 'Corporate'
                                ? unit.camPerSqFt
                                  ? `CAM Rs.${unit.camPerSqFt}/Sq.Ft`
                                  : unit.facing
                                : `${unit.facing} Facing`}
                          </div>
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
                                href={`/developer/vastu?mode=analysis&unitId=${encodeURIComponent(unit._id)}`}
                                title="Open Vastu Audit"
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-amber-500/25 text-[11px] font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-500/10 tabular-nums"
                              >
                                <Compass className="w-3 h-3" />
                                {unit.vastu.complianceScore}%
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => setCostSheetUnit(unit)}
                              title="Cost Sheet"
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-white/10 cursor-pointer"
                            >
                              <Calculator className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEditKey(key)}
                              title="Edit Unit"
                              className={`p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-white/10 cursor-pointer transition-opacity ${
                                isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
                              }`}
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => requestDeleteUnit(unit, e)}
                              title="Delete Unit"
                              className={`p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer transition-opacity ${
                                isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
                              }`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                {scope === 'broker' &&
                  visibleProperties.map((prop) => {
                    const key = `prop:${prop._id}`;
                    const isSelected = selectedKeys.includes(key);
                    const cat = getPropertyCategory(prop);
                    const isCoBroke = prop.inventoryCategory === 'Co-Broking Network';
                    const isUnmasked = Boolean(unmaskedProperties[prop._id]);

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
                        className={`group rounded-xl border overflow-hidden transition-colors cursor-pointer select-none flex flex-col justify-between ${
                          isSelected
                            ? 'border-emerald-500 bg-emerald-500/8 ring-2 ring-emerald-500/35'
                            : 'border-slate-200/80 dark:border-white/10 bg-white dark:bg-zinc-900/90 hover:border-slate-300 dark:hover:border-white/20'
                        }`}
                      >
                        <div className="relative h-28 bg-slate-100 dark:bg-zinc-800 overflow-hidden">
                          <img
                            src={prop.images?.[0] || FALLBACK_PROPERTY_IMG}
                            alt={prop.title}
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute top-2 right-2">
                            <span
                              className={`px-2 py-0.5 rounded-md border text-[11px] font-medium bg-white/90 dark:bg-zinc-900/90 backdrop-blur-sm ${getStatusAccentClass(prop.status)}`}
                            >
                              {prop.status}
                            </span>
                          </div>
                        </div>

                        <div className="p-3.5 space-y-2 flex-1 flex flex-col justify-between">
                          <div>
                            <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100 truncate">
                              {prop.title}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                              {prop.community}, {prop.city}
                            </div>
                            <div className="mt-1.5 text-xs text-slate-600 dark:text-zinc-300 truncate">
                              {cat === 'Agricultural'
                                ? `Survey ${prop.surveyNumber || 'Pending'} / ${formatAreaMetric(
                                    prop.carpetAreaSqFt ?? prop.builtUpAreaSqFt,
                                    prop.areaUnit,
                                    prop.landAreaValue
                                  )}`
                                : cat === 'Corporate'
                                  ? `${prop.propertyType} / ${formatAreaMetric(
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
                                  title={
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
                                  title="Auto-Branded Brochure"
                                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-white/10 cursor-pointer"
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleEditKey(key)}
                                title="Edit Property"
                                className={`p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-white/10 cursor-pointer transition-opacity ${
                                  isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
                                }`}
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => requestDeleteProperty(prop, e)}
                                title="Delete Property"
                                className={`p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer transition-opacity ${
                                  isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
                                }`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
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

          {/* Right Preview Inspector Overlay Drawer (never resizes folder grid) */}
          {inspectorOpen && inspectorSelection && (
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
                  setItemModalOpen(true);
                }}
                onDeleteUnit={requestDeleteUnit}
                onEditProperty={(prop) => {
                  setEditingUnit(null);
                  setEditingProperty(prop);
                  setItemModalOpen(true);
                }}
                onDeleteProperty={requestDeleteProperty}
                onOpenBrochure={onOpenBrochure}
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
                      <PanelRight className="w-3.5 h-3.5" /> Preview Details
                    </button>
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
                      <PanelRight className="w-3.5 h-3.5" /> Preview Details
                    </button>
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
                      href={`/developer/vastu?mode=analysis&unitId=${encodeURIComponent(unit._id)}`}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10"
                    >
                      <Compass className="w-3.5 h-3.5" /> Vastu Geometry Audit
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingUnit(unit);
                        setEditingProperty(null);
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

      {/* Modals */}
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

      <ItemFormModal
        open={itemModalOpen}
        scope={scope}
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

      <UnitHoldStatusModal
        unit={holdStatusUnit}
        onClose={() => setHoldStatusUnit(null)}
        onUpdated={fetchExplorerData}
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
  );
};
