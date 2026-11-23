'use client';

import React from 'react';
import {
  Briefcase,
  Building2,
  Calculator,
  Compass,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  Folder,
  FolderInput,
  Lock,
  Share2,
  Sprout,
  Trash2,
  X
} from 'lucide-react';
import {
  DirectoryScope,
  RealEstateDirectory,
  RealEstateProject,
  RealEstateProperty,
  RealEstateUnit
} from '@/types/realEstate';
import { RE_BTN_PRIMARY, RE_BTN_SECONDARY } from './RealEstatePrimitives';
import { formatCompactMoney } from './realEstateUtils';

type SelectedEntity =
  | { kind: 'folder'; directory: RealEstateDirectory; project?: RealEstateProject; childCount: number }
  | { kind: 'unit'; unit: RealEstateUnit }
  | { kind: 'property'; property: RealEstateProperty };

interface ExplorerInspectorPaneProps {
  scope: DirectoryScope;
  selected: SelectedEntity | null;
  unmaskedProperties: Record<string, boolean>;
  onToggleMaskProperty: (id: string) => void;
  onClose: () => void;
  onOpenFolder: (dir: RealEstateDirectory) => void;
  onShareFolder: (dir: RealEstateDirectory) => void;
  onShareSingleLink: (url: string) => void;
  onToggleVisibility: (payload: {
    folderIds?: string[];
    unitIds?: string[];
    propertyIds?: string[];
    isPublicHidden: boolean;
  }) => void;
  onOpenMove: () => void;
  onEditProject: (proj: RealEstateProject) => void;
  onEditFolder: (dir: RealEstateDirectory) => void;
  onDeleteFolder: (dir: RealEstateDirectory) => void;
  onOpenCostSheet: (unit: RealEstateUnit) => void;
  onOpenHoldStatus: (unit: RealEstateUnit) => void;
  onEditUnit: (unit: RealEstateUnit) => void;
  onDeleteUnit: (unit: RealEstateUnit) => void;
  onEditProperty: (prop: RealEstateProperty) => void;
  onDeleteProperty: (prop: RealEstateProperty) => void;
  onOpenBrochure?: (prop: RealEstateProperty) => void;
  isCollectionView?: boolean;
  onRemoveFromShortlist?: (payload: { unitIds?: string[]; propertyIds?: string[] }) => void;
  shareQuery?: string;
}

const FALLBACK_IMG =
  'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=900&q=80';

export const ExplorerInspectorPane: React.FC<ExplorerInspectorPaneProps> = ({
  scope,
  selected,
  unmaskedProperties,
  onToggleMaskProperty,
  onClose,
  onOpenFolder,
  onShareFolder,
  onShareSingleLink,
  onToggleVisibility,
  onOpenMove,
  onEditProject,
  onEditFolder,
  onDeleteFolder,
  onOpenCostSheet,
  onOpenHoldStatus,
  onEditUnit,
  onDeleteUnit,
  onEditProperty,
  onDeleteProperty,
  onOpenBrochure,
  isCollectionView,
  onRemoveFromShortlist,
  shareQuery = ''
}) => {
  if (!selected) return null;

  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  return (
    <aside className="h-full w-full p-4 space-y-4 overflow-y-auto text-xs">
      <div className="flex items-start justify-between gap-2">
        <span className="font-semibold text-slate-900 dark:text-white">Preview</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close preview"
          className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {selected.kind === 'folder' && (() => {
        const { directory, project, childCount } = selected;
        const hidden = Boolean(directory.isPublicHidden);
        return (
          <div className="space-y-4">
            <div className="aspect-[16/10] rounded-xl overflow-hidden bg-slate-100 dark:bg-[#121216] border border-slate-200/70 dark:border-white/10 flex items-center justify-center">
              {directory.coverImage || project?.heroImage ? (
                <img
                  src={directory.coverImage || project?.heroImage}
                  alt={directory.name}
                  className="w-full h-full object-cover"
                />
              ) : directory.category === 'Corporate' ? (
                <Briefcase className="w-9 h-9 text-slate-400" />
              ) : directory.category === 'Agricultural' ? (
                <Sprout className="w-9 h-9 text-slate-400" />
              ) : (
                <Folder className="w-9 h-9 text-slate-400" />
              )}
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{directory.name}</h3>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                {directory.category} folder · {childCount} items
              </p>
              {project && (
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                  {project.location}, {project.city} · RERA {project.reraNumber}
                </p>
              )}
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/70 dark:border-white/10 space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-zinc-400">Public Share</span>
                <span className="font-medium text-slate-800 dark:text-zinc-200">
                  {hidden
                    ? 'Hidden'
                    : directory.sharePolicy?.revokedAt
                    ? 'Revoked'
                    : directory.sharePolicy?.isEnabled
                    ? 'Enabled'
                    : 'Paused'}
                </span>
              </div>
              {project?.permissibleFsi && (
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-zinc-400">FSI / Open Split</span>
                  <span>
                    {project.permissibleFsi}x / {project.openSpacePct ?? 70}%
                  </span>
                </div>
              )}
              {project?.corporateMeta?.grade && (
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-zinc-400">Grade &amp; Yield</span>
                  <span>
                    {project.corporateMeta.grade} · {project.corporateMeta.leaseYieldPct || 7.5}%
                  </span>
                </div>
              )}
              {project?.agriculturalMeta?.totalAcres && (
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-zinc-400">Land Area</span>
                  <span>
                    {project.agriculturalMeta.totalAcres} Acres · {project.agriculturalMeta.naStatus}
                  </span>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => onOpenFolder(directory)}
                className={`${RE_BTN_PRIMARY} w-full`}
              >
                Open Folder
              </button>
              <button
                type="button"
                onClick={() => onShareFolder(directory)}
                className={`${RE_BTN_SECONDARY} w-full`}
              >
                <Share2 className="w-3.5 h-3.5" /> Share Gallery Link
              </button>
              <button
                type="button"
                onClick={() =>
                  onToggleVisibility({ folderIds: [directory._id], isPublicHidden: !hidden })
                }
                className={`${RE_BTN_SECONDARY} w-full`}
              >
                {hidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                <span>{hidden ? 'Show in Public Share' : 'Hide from Public Share'}</span>
              </button>
              <div className="grid grid-cols-2 gap-2">
                {project && directory.kind === 'project_root' ? (
                  <button
                    type="button"
                    onClick={() => onEditProject(project)}
                    className={RE_BTN_SECONDARY}
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onEditFolder(directory)}
                    className={RE_BTN_SECONDARY}
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Rename
                  </button>
                )}
                <button type="button" onClick={onOpenMove} className={RE_BTN_SECONDARY}>
                  <FolderInput className="w-3.5 h-3.5" /> Move
                </button>
              </div>
              <button
                type="button"
                onClick={() => onDeleteFolder(directory)}
                className={`${RE_BTN_SECONDARY} w-full text-rose-600 dark:text-rose-400`}
              >
                <Trash2 className="w-3.5 h-3.5" /> {directory.kind === 'project_root' ? 'Delete Project' : 'Delete Folder'}
              </button>
            </div>
          </div>
        );
      })()}

      {selected.kind === 'unit' && (() => {
        const u = selected.unit;
        const hidden = Boolean(u.isPublicHidden);
        const unitUrl = `${origin}/p/${encodeURIComponent(u.projectSlug || 'project')}/${encodeURIComponent(u.slug || u.unitNumber)}${shareQuery}`;
        return (
          <div className="space-y-4">
            <div className="aspect-[16/10] rounded-xl overflow-hidden bg-slate-100 dark:bg-[#121216] border border-slate-200/70 dark:border-white/10">
              <img src={u.assets?.heroImage || FALLBACK_IMG} alt={u.unitNumber} className="w-full h-full object-cover" />
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Unit {u.unitNumber} · {u.unitType}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                {u.projectName} · {u.tower} · Floor {u.floor}
              </p>
              <p className="text-sm font-bold text-slate-900 dark:text-white mt-2 tabular-nums">
                {formatCompactMoney(u.totalAgreementValue, u.currency)}
              </p>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/70 dark:border-white/10 space-y-1.5 tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-zinc-400">Status</span>
                <span className="font-medium">{u.status}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-zinc-400">Area</span>
                <span>
                  {u.areaUnit && u.areaUnit !== 'Sq.Ft' && u.landAreaValue
                    ? `${u.landAreaValue} ${u.areaUnit}`
                    : `${u.carpetAreaSqFt} sq.ft`}
                </span>
              </div>
              {u.surveyNumber && (
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-zinc-400">Survey / NA</span>
                  <span>{u.surveyNumber} ({u.naStatus || 'Agri'})</span>
                </div>
              )}
              {u.camPerSqFt ? (
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-zinc-400">CAM / Lease</span>
                  <span>₹{u.camPerSqFt}/sqft</span>
                </div>
              ) : null}
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-zinc-400">Visibility</span>
                <span>{hidden ? 'Hidden from Share' : 'Public Ready'}</span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => onOpenCostSheet(u)} className={RE_BTN_PRIMARY}>
                  <Calculator className="w-3.5 h-3.5" /> Cost Sheet
                </button>
                <button type="button" onClick={() => onShareSingleLink(unitUrl)} className={RE_BTN_SECONDARY}>
                  <Share2 className="w-3.5 h-3.5" /> Share Unit
                </button>
              </div>
              <button
                type="button"
                onClick={() => onToggleVisibility({ unitIds: [u._id], isPublicHidden: !hidden })}
                className={`${RE_BTN_SECONDARY} w-full`}
              >
                {hidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                <span>{hidden ? 'Show in Public Share' : 'Hide from Public Share'}</span>
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => onOpenHoldStatus(u)} className={RE_BTN_SECONDARY}>
                  <Lock className="w-3.5 h-3.5" /> Status Lock
                </button>
                <button type="button" onClick={onOpenMove} className={RE_BTN_SECONDARY}>
                  <FolderInput className="w-3.5 h-3.5" /> Move
                </button>
                <button type="button" onClick={() => onEditUnit(u)} className={RE_BTN_SECONDARY}>
                  <Edit3 className="w-3.5 h-3.5" /> Edit
                </button>
                <a
                  href={`/developer/vastu?mode=analysis&unitId=${encodeURIComponent(u._id)}&autoload=1&returnTo=${encodeURIComponent(`/?vertical=developer_os&tab=developer_os&subtab=projects${u.folderId ? `&folderId=${u.folderId}` : ''}&reopenUnitId=${u._id}`)}`}
                  className={RE_BTN_SECONDARY}
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>{u.vastu?.complianceScore ? `Vastu ${u.vastu.complianceScore}%` : 'Vastu Audit'}</span>
                </a>
              </div>
              {isCollectionView && onRemoveFromShortlist && (
                <button
                  type="button"
                  onClick={() => onRemoveFromShortlist({ unitIds: [u._id] })}
                  className={`${RE_BTN_SECONDARY} w-full`}
                >
                  <X className="w-3.5 h-3.5" /> Remove from Shortlist
                </button>
              )}
              <button
                type="button"
                onClick={() => onDeleteUnit(u)}
                className={`${RE_BTN_SECONDARY} w-full text-rose-600 dark:text-rose-400`}
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete Unit
              </button>
            </div>
          </div>
        );
      })()}

      {selected.kind === 'property' && (() => {
        const p = selected.property as RealEstateProperty & {
          inventoryCategory?: string;
          ownerDetails?: { phone?: string; flatNumber?: string };
          coBrokingDetails?: { isSharedOnNetwork?: boolean };
        };
        const hidden = Boolean(p.isPublicHidden);
        const propUrl = `${origin}/p/property/${encodeURIComponent(p.propertyCode || p._id)}${shareQuery}`;
        const isCoBroking =
          p.inventoryCategory === 'Co-Broking Network' || Boolean(p.coBrokingDetails?.isSharedOnNetwork);
        const isUnmasked = Boolean(unmaskedProperties[p._id || p.propertyCode]);
        return (
          <div className="space-y-4">
            <div className="aspect-[16/10] rounded-xl overflow-hidden bg-slate-100 dark:bg-[#121216] border border-slate-200/70 dark:border-white/10">
              <img src={p.images?.[0] || FALLBACK_IMG} alt={p.title} className="w-full h-full object-cover" />
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{p.title}</h3>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                {p.community}, {p.city} · {p.propertyType}
              </p>
              <p className="text-sm font-bold text-slate-900 dark:text-white mt-2 tabular-nums">
                {formatCompactMoney(p.price, p.currency)}
              </p>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/70 dark:border-white/10 space-y-1.5 tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-zinc-400">Status</span>
                <span className="font-medium">{p.status}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-zinc-400">Area</span>
                <span>
                  {p.areaUnit && p.areaUnit !== 'Sq.Ft' && p.landAreaValue
                    ? `${p.landAreaValue} ${p.areaUnit}`
                    : `${p.carpetAreaSqFt || p.builtUpAreaSqFt} sq.ft`}
                </span>
              </div>
              {isCoBroking && (
                <div className="pt-1 border-t border-slate-200/70 dark:border-white/10 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-zinc-400">Owner Vault</span>
                    <button
                      type="button"
                      onClick={() => onToggleMaskProperty(p._id || p.propertyCode)}
                      className="font-semibold text-slate-900 dark:text-white hover:underline cursor-pointer"
                    >
                      {isUnmasked ? 'Mask Owner' : 'Request Unmask'}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-zinc-300">
                    Flat: {isUnmasked ? p.ownerDetails?.flatNumber || 'Flat 1402, Tower B' : '•••••• (Masked)'}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-zinc-300">
                    Contact: {isUnmasked ? p.ownerDetails?.phone || '+91 98200 44551' : '•••••••••• (Masked)'}
                  </p>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-zinc-400">Visibility</span>
                <span>{hidden ? 'Hidden from Share' : 'Public Ready'}</span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => onShareSingleLink(propUrl)} className={RE_BTN_PRIMARY}>
                  <Share2 className="w-3.5 h-3.5" /> Share Card
                </button>
                {scope === 'broker' && onOpenBrochure ? (
                  <button type="button" onClick={() => onOpenBrochure(p)} className={RE_BTN_SECONDARY}>
                    <FileText className="w-3.5 h-3.5" /> Brochure
                  </button>
                ) : (
                  <button type="button" onClick={onOpenMove} className={RE_BTN_SECONDARY}>
                    <FolderInput className="w-3.5 h-3.5" /> Move
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => onToggleVisibility({ propertyIds: [p._id], isPublicHidden: !hidden })}
                className={`${RE_BTN_SECONDARY} w-full`}
              >
                {hidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                <span>{hidden ? 'Show in Public Share' : 'Hide from Public Share'}</span>
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={onOpenMove} className={RE_BTN_SECONDARY}>
                  <FolderInput className="w-3.5 h-3.5" /> Move
                </button>
                <button type="button" onClick={() => onEditProperty(p)} className={RE_BTN_SECONDARY}>
                  <Edit3 className="w-3.5 h-3.5" /> Edit
                </button>
                <a
                  href={`/broker/vastu?mode=analysis&propertyId=${encodeURIComponent(p._id)}&autoload=1&returnTo=${encodeURIComponent(`/?vertical=broker_os&tab=broker_os&subtab=properties${p.folderId ? `&folderId=${p.folderId}` : ''}&reopenPropId=${p._id}`)}`}
                  className={RE_BTN_SECONDARY}
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>{p.vastu?.complianceScore ? `Vastu ${p.vastu.complianceScore}%` : 'Vastu Audit'}</span>
                </a>
                <a href={propUrl} target="_blank" rel="noreferrer" className={RE_BTN_SECONDARY}>
                  <Building2 className="w-3.5 h-3.5" /> Public Card
                </a>
              </div>
              {isCollectionView && onRemoveFromShortlist && (
                <button
                  type="button"
                  onClick={() => onRemoveFromShortlist({ propertyIds: [p._id] })}
                  className={`${RE_BTN_SECONDARY} w-full`}
                >
                  <X className="w-3.5 h-3.5" /> Remove from Shortlist
                </button>
              )}
              <button
                type="button"
                onClick={() => onDeleteProperty(p)}
                className={`${RE_BTN_SECONDARY} w-full text-rose-600 dark:text-rose-400`}
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete Property
              </button>
            </div>
          </div>
        );
      })()}
    </aside>
  );
};
