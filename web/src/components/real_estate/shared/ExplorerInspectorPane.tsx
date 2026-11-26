'use client';

import React from 'react';
import {
  ArrowUpRight,
  Briefcase,
  Building2,
  Calculator,
  Calendar,
  Compass,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  FileCheck,
  FileText,
  Folder,
  FolderInput,
  Layers,
  Lock,
  MessageSquare,
  Send,
  Share2,
  Sprout,
  Trash2,
  X
} from 'lucide-react';
import {
  DirectoryScope,
  RealEstateDeal,
  RealEstateDirectory,
  RealEstateLead,
  RealEstateMandate,
  RealEstateProject,
  RealEstateProperty,
  RealEstateUnit
} from '@/types/realEstate';
import { RE_BTN_PRIMARY, RE_BTN_SECONDARY } from './RealEstatePrimitives';
import { formatCompactMoney } from './realEstateUtils';

export interface DirectoryBreakdown {
  total: number;
  available: number;
  held: number;
  inDeal: number;
  booked: number;
  sold: number;
}

type SelectedEntity =
  | {
      kind: 'folder';
      directory: RealEstateDirectory;
      project?: RealEstateProject;
      mandate?: RealEstateMandate;
      childCount: number;
      breakdown?: DirectoryBreakdown;
    }
  | { kind: 'unit'; unit: RealEstateUnit; deal?: RealEstateDeal; holdMinutesLeft?: number | null }
  | { kind: 'property'; property: RealEstateProperty; deal?: RealEstateDeal };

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
  onBulkGenerateMandate?: (mandate: RealEstateMandate) => void;
  onCreateDealFromUnit?: (unit: RealEstateUnit) => void;
  onCreateDealFromProperty?: (prop: RealEstateProperty) => void;
  onBookSiteVisit?: (payload: { targetTitle: string; buyerName?: string; buyerPhone?: string }) => void;
  onSendWhatsAppPitch?: (pitchText: string, phone?: string) => void;
  onCopyWhatsAppPitch?: (pitchText: string) => void;
  matchedLeads?: RealEstateLead[];
  onOpenDeals?: () => void;
  creatingDealUnitId?: string | null;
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
  onBulkGenerateMandate,
  onCreateDealFromUnit,
  onCreateDealFromProperty,
  onBookSiteVisit,
  onSendWhatsAppPitch,
  onCopyWhatsAppPitch,
  matchedLeads = [],
  onOpenDeals,
  creatingDealUnitId,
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
        const { directory, project, mandate, childCount, breakdown } = selected;
        const hidden = Boolean(directory.isPublicHidden);
        return (
          <div className="space-y-4">
            <div className="aspect-[16/10] rounded-xl overflow-hidden bg-slate-100 dark:bg-[#121216] border border-slate-200/70 dark:border-white/10 flex items-center justify-center">
              {directory.coverImage || project?.heroImage ? (
                /* eslint-disable-next-line @next/next/no-img-element */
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
              <p className="text-[11.5px] text-slate-600 dark:text-zinc-400 mt-0.5">
                {directory.category} folder · {childCount} items
              </p>
              {project && (
                <p className="text-[11.5px] text-slate-600 dark:text-zinc-400 mt-1">
                  {project.location}, {project.city} · RERA {project.reraNumber}
                </p>
              )}
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/70 dark:border-white/10 space-y-1.5">
              {mandate && (
                <>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-600 dark:text-zinc-400">Mandate</span>
                    <span className="font-medium text-amber-600 dark:text-amber-400 text-right">
                      {mandate.mandateCode} · {mandate.mandateType}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-600 dark:text-zinc-400">Developer Client</span>
                    <span className="font-medium text-slate-800 dark:text-zinc-200 text-right truncate">
                      {mandate.developerName}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2 tabular-nums">
                    <span className="text-slate-600 dark:text-zinc-400">CP Slab</span>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      {mandate.commissionSlabPct}%
                    </span>
                  </div>
                </>
              )}
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-zinc-400">Public Share</span>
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
                  <span className="text-slate-600 dark:text-zinc-400">FSI / Open Split</span>
                  <span>
                    {project.permissibleFsi}x / {project.openSpacePct ?? 70}%
                  </span>
                </div>
              )}
              {project?.corporateMeta?.grade && (
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-zinc-400">Grade &amp; Yield</span>
                  <span>
                    {project.corporateMeta.grade} · {project.corporateMeta.leaseYieldPct || 7.5}%
                  </span>
                </div>
              )}
              {project?.agriculturalMeta?.totalAcres && (
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-zinc-400">Land Area</span>
                  <span>
                    {project.agriculturalMeta.totalAcres} Acres · {project.agriculturalMeta.naStatus}
                  </span>
                </div>
              )}
            </div>

            {breakdown && breakdown.total > 0 && (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/70 dark:border-white/10 space-y-2">
                <div className="text-[11.5px] font-medium text-slate-600 dark:text-zinc-400">
                  Inventory Segments
                </div>
                <div className="grid grid-cols-5 gap-1.5 text-center tabular-nums">
                  <div className="rounded-lg bg-white dark:bg-zinc-900 border border-slate-200/70 dark:border-white/[0.07] py-1.5 px-1">
                    <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">{breakdown.available}</div>
                    <div className="text-[11.5px] text-slate-600 dark:text-zinc-400">Avail</div>
                  </div>
                  <div className="rounded-lg bg-white dark:bg-zinc-900 border border-slate-200/70 dark:border-white/[0.07] py-1.5 px-1">
                    <div className="text-xs font-semibold text-amber-600 dark:text-amber-400">{breakdown.held}</div>
                    <div className="text-[11.5px] text-slate-600 dark:text-zinc-400">Held</div>
                  </div>
                  <div className="rounded-lg bg-white dark:bg-zinc-900 border border-slate-200/70 dark:border-white/[0.07] py-1.5 px-1">
                    <div className="text-xs font-semibold text-sky-600 dark:text-sky-400">{breakdown.inDeal}</div>
                    <div className="text-[11.5px] text-slate-600 dark:text-zinc-400">Deal</div>
                  </div>
                  <div className="rounded-lg bg-white dark:bg-zinc-900 border border-slate-200/70 dark:border-white/[0.07] py-1.5 px-1">
                    <div className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">{breakdown.booked}</div>
                    <div className="text-[11.5px] text-slate-600 dark:text-zinc-400">Book</div>
                  </div>
                  <div className="rounded-lg bg-white dark:bg-zinc-900 border border-slate-200/70 dark:border-white/[0.07] py-1.5 px-1">
                    <div className="text-xs font-semibold text-slate-700 dark:text-zinc-300">{breakdown.sold}</div>
                    <div className="text-[11.5px] text-slate-600 dark:text-zinc-400">Sold</div>
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => onOpenFolder(directory)}
                className={`${RE_BTN_PRIMARY} w-full`}
              >
                Open Folder
              </button>
              {mandate && onBulkGenerateMandate && (
                <button
                  type="button"
                  onClick={() => onBulkGenerateMandate(mandate)}
                  className={`${RE_BTN_SECONDARY} w-full`}
                >
                  <Layers className="w-3.5 h-3.5" /> Bulk Generate Units
                </button>
              )}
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
        const vastuHref =
          scope === 'broker'
            ? `/broker/vastu?mode=analysis&unitId=${encodeURIComponent(u._id)}&autoload=1&returnTo=${encodeURIComponent(`/?vertical=broker_os&tab=broker_os&subtab=properties${u.folderId ? `&folderId=${u.folderId}` : ''}&reopenUnitId=${u._id}`)}`
            : `/developer/vastu?mode=analysis&unitId=${encodeURIComponent(u._id)}&autoload=1&returnTo=${encodeURIComponent(`/?vertical=developer_os&tab=developer_os&subtab=projects${u.folderId ? `&folderId=${u.folderId}` : ''}&reopenUnitId=${u._id}`)}`;
        return (
          <div className="space-y-4">
            <div className="aspect-[16/10] rounded-xl overflow-hidden bg-slate-100 dark:bg-[#121216] border border-slate-200/70 dark:border-white/10">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={u.assets?.heroImage || FALLBACK_IMG} alt={u.unitNumber} className="w-full h-full object-cover" />
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Unit {u.unitNumber} · {u.unitType}
              </h3>
              <p className="text-[11.5px] text-slate-600 dark:text-zinc-400 mt-0.5">
                {u.projectName} · {u.tower} · Floor {u.floor}
              </p>
              <p className="text-sm font-bold text-slate-900 dark:text-white mt-2 tabular-nums">
                {formatCompactMoney(u.totalAgreementValue, u.currency)}
              </p>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/70 dark:border-white/10 space-y-1.5 tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-zinc-400">Status</span>
                <span className="font-medium">{u.status}</span>
              </div>
              {u.heldByBuyerName && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-600 dark:text-zinc-400">
                    {u.status === 'Sold' ? 'Sold To' : u.status === 'Booked' ? 'Booked By' : u.status === 'Reserved' ? 'Reserved For' : 'Held By'}
                  </span>
                  <span className="font-medium text-amber-600 dark:text-amber-400 truncate">
                    {u.heldByBuyerName}
                  </span>
                </div>
              )}
              {u.status === 'Held' && typeof selected.holdMinutesLeft === 'number' && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-600 dark:text-zinc-400">Hold Window</span>
                  <span className="font-medium text-amber-600 dark:text-amber-400">
                    {selected.holdMinutesLeft}m remaining
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-zinc-400">Area</span>
                <span>
                  {u.areaUnit && u.areaUnit !== 'Sq.Ft' && u.landAreaValue
                    ? `${u.landAreaValue} ${u.areaUnit}`
                    : `${u.carpetAreaSqFt} sq.ft`}
                </span>
              </div>
              {u.surveyNumber && (
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-zinc-400">Survey / NA</span>
                  <span>{u.surveyNumber} ({u.naStatus || 'Agri'})</span>
                </div>
              )}
              {u.camPerSqFt ? (
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-zinc-400">CAM / Lease</span>
                  <span>₹{u.camPerSqFt}/sqft</span>
                </div>
              ) : null}
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-zinc-400">Visibility</span>
                <span>{hidden ? 'Hidden from Share' : 'Public Ready'}</span>
              </div>
            </div>

            {selected.deal && (
              <div className="p-3 rounded-xl bg-indigo-500/8 dark:bg-indigo-500/10 border border-indigo-500/20 space-y-1.5 tabular-nums">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                    {selected.deal.dealNumber}
                  </span>
                  <span className="text-[11.5px] font-medium text-slate-700 dark:text-zinc-200">
                    {selected.deal.stage}
                  </span>
                </div>
                <div className="flex justify-between gap-2 text-[11.5px]">
                  <span className="text-slate-600 dark:text-zinc-400">Buyer</span>
                  <span className="font-medium text-slate-900 dark:text-zinc-100 truncate">
                    {selected.deal.clientName}
                  </span>
                </div>
                <div className="flex justify-between gap-2 text-[11.5px]">
                  <span className="text-slate-600 dark:text-zinc-400">Deal Value</span>
                  <span className="font-medium text-slate-900 dark:text-zinc-100">
                    {formatCompactMoney(selected.deal.dealValue, selected.deal.currency)}
                  </span>
                </div>
                {typeof selected.deal.totalPaid === 'number' && selected.deal.totalPaid > 0 && (
                  <div className="flex justify-between gap-2 text-[11.5px]">
                    <span className="text-slate-600 dark:text-zinc-400">Collected</span>
                    <span className="font-medium text-emerald-700 dark:text-emerald-300">
                      {formatCompactMoney(selected.deal.totalPaid, selected.deal.currency)}
                    </span>
                  </div>
                )}
              </div>
            )}

            {scope === 'broker' && matchedLeads.length > 0 && (onSendWhatsAppPitch || onBookSiteVisit) && (() => {
              const pitchText = `*${u.projectName} · Unit ${u.unitNumber}*\n${u.unitType} | ${
                u.areaUnit && u.areaUnit !== 'Sq.Ft' && u.landAreaValue
                  ? `${u.landAreaValue} ${u.areaUnit}`
                  : `${u.carpetAreaSqFt} sq.ft`
              } | ${u.facing} | Floor ${u.floor}\nPrice: ${formatCompactMoney(u.totalAgreementValue, u.currency)}${u.isOcReceived ? ' (OC Ready · 0% GST)' : ''}${
                u.vastu?.complianceScore ? `\nVastu Score: ${u.vastu.complianceScore}/100` : ''
              }\nDetails & Cost Sheet: ${unitUrl}`;

              return (
                <div className="p-3 rounded-xl bg-amber-500/8 dark:bg-amber-500/10 border border-amber-500/20 space-y-2">
                  <div className="text-[11.5px] font-semibold text-amber-800 dark:text-amber-300">
                    Matched Buyers ({matchedLeads.length})
                  </div>
                  <div className="space-y-1.5">
                    {matchedLeads.slice(0, 3).map((buyer) => (
                      <div key={buyer._id} className="flex items-center justify-between gap-2 text-[11.5px]">
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 dark:text-zinc-100 truncate">
                            {buyer.fullName || buyer.name}
                          </div>
                          <div className="text-slate-600 dark:text-zinc-400 truncate tabular-nums">
                            {buyer.rating || 'Warm'} · {buyer.stage}
                          </div>
                        </div>
                        {onSendWhatsAppPitch && (
                          <button
                            type="button"
                            onClick={() => onSendWhatsAppPitch(`Hi ${buyer.fullName || buyer.name},\n${pitchText}`, buyer.phone)}
                            aria-label={`Send WhatsApp pitch to ${buyer.fullName || buyer.name}`}
                            data-tahoe-tooltip="Pitch on WhatsApp"
                            className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11.5px] font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer"
                          >
                            <Send className="w-3 h-3" />
                            <span>Pitch</span>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            <div className="space-y-2">
              {selected.deal && onOpenDeals && (
                <button
                  type="button"
                  onClick={onOpenDeals}
                  className={`${RE_BTN_PRIMARY} w-full`}
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  <span>View Deal · {selected.deal.dealNumber}</span>
                </button>
              )}
              {scope === 'broker' && onCreateDealFromUnit && !selected.deal && u.status !== 'Sold' && (
                <button
                  type="button"
                  disabled={creatingDealUnitId === u._id}
                  onClick={() => onCreateDealFromUnit(u)}
                  className={`${RE_BTN_PRIMARY} w-full`}
                >
                  <FileCheck className="w-3.5 h-3.5" />
                  <span>{creatingDealUnitId === u._id ? 'Creating Deal...' : 'Create Booking Deal'}</span>
                </button>
              )}
              {scope === 'broker' && onBookSiteVisit && u.status !== 'Sold' && (
                <button
                  type="button"
                  onClick={() =>
                    onBookSiteVisit({
                      targetTitle: `${u.projectName} · Unit ${u.unitNumber}`,
                      buyerName: u.heldByBuyerName,
                    })
                  }
                  className={`${RE_BTN_SECONDARY} w-full`}
                >
                  <Calendar className="w-3.5 h-3.5" /> Schedule Site Visit
                </button>
              )}
              {scope === 'broker' && (onSendWhatsAppPitch || onCopyWhatsAppPitch) && (() => {
                const pitchText = `*${u.projectName} · Unit ${u.unitNumber}*\n${u.unitType} | ${
                  u.areaUnit && u.areaUnit !== 'Sq.Ft' && u.landAreaValue
                    ? `${u.landAreaValue} ${u.areaUnit}`
                    : `${u.carpetAreaSqFt} sq.ft`
                } | ${u.facing} | Floor ${u.floor}\nPrice: ${formatCompactMoney(u.totalAgreementValue, u.currency)}${u.isOcReceived ? ' (OC Ready · 0% GST)' : ''}\nInteractive Card: ${unitUrl}`;
                return (
                  <div className="grid grid-cols-2 gap-2">
                    {onSendWhatsAppPitch && (
                      <button
                        type="button"
                        onClick={() => onSendWhatsAppPitch(pitchText)}
                        className={RE_BTN_SECONDARY}
                      >
                        <MessageSquare className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> WhatsApp Pitch
                      </button>
                    )}
                    {onCopyWhatsAppPitch && (
                      <button
                        type="button"
                        onClick={() => onCopyWhatsAppPitch(pitchText)}
                        className={RE_BTN_SECONDARY}
                      >
                        <Copy className="w-3.5 h-3.5" /> Copy Pitch
                      </button>
                    )}
                  </div>
                );
              })()}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onOpenCostSheet(u)}
                  className={scope === 'broker' ? RE_BTN_SECONDARY : RE_BTN_PRIMARY}
                >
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
                <a href={vastuHref} className={RE_BTN_SECONDARY}>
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
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.images?.[0] || FALLBACK_IMG} alt={p.title} className="w-full h-full object-cover" />
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{p.title}</h3>
              <p className="text-[11.5px] text-slate-600 dark:text-zinc-400 mt-0.5">
                {p.community}, {p.city} · {p.propertyType}
              </p>
              <p className="text-sm font-bold text-slate-900 dark:text-white mt-2 tabular-nums">
                {formatCompactMoney(p.price, p.currency)}
              </p>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#121216] border border-slate-200/70 dark:border-white/10 space-y-1.5 tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-zinc-400">Status</span>
                <span className="font-medium">{p.status}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-zinc-400">Area</span>
                <span>
                  {p.areaUnit && p.areaUnit !== 'Sq.Ft' && p.landAreaValue
                    ? `${p.landAreaValue} ${p.areaUnit}`
                    : `${p.carpetAreaSqFt || p.builtUpAreaSqFt} sq.ft`}
                </span>
              </div>
              {isCoBroking && (
                <div className="pt-1 border-t border-slate-200/70 dark:border-white/10 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600 dark:text-zinc-400">Owner Vault</span>
                    <button
                      type="button"
                      onClick={() => onToggleMaskProperty(p._id || p.propertyCode)}
                      className="font-semibold text-slate-900 dark:text-white hover:underline cursor-pointer"
                    >
                      {isUnmasked ? 'Mask Owner' : 'Request Unmask'}
                    </button>
                  </div>
                  <p className="text-[11.5px] text-slate-600 dark:text-zinc-300">
                    Flat: {isUnmasked ? p.ownerDetails?.flatNumber || 'Flat 1402, Tower B' : '•••••• (Masked)'}
                  </p>
                  <p className="text-[11.5px] text-slate-600 dark:text-zinc-300">
                    Contact: {isUnmasked ? p.ownerDetails?.phone || '+91 98200 44551' : '•••••••••• (Masked)'}
                  </p>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-zinc-400">Visibility</span>
                <span>{hidden ? 'Hidden from Share' : 'Public Ready'}</span>
              </div>
            </div>

            {selected.deal && (
              <div className="p-3 rounded-xl bg-indigo-500/8 dark:bg-indigo-500/10 border border-indigo-500/20 space-y-1.5 tabular-nums">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                    {selected.deal.dealNumber}
                  </span>
                  <span className="text-[11.5px] font-medium text-slate-700 dark:text-zinc-200">
                    {selected.deal.stage}
                  </span>
                </div>
                <div className="flex justify-between gap-2 text-[11.5px]">
                  <span className="text-slate-600 dark:text-zinc-400">Buyer / Client</span>
                  <span className="font-medium text-slate-900 dark:text-zinc-100 truncate">
                    {selected.deal.clientName}
                  </span>
                </div>
                <div className="flex justify-between gap-2 text-[11.5px]">
                  <span className="text-slate-600 dark:text-zinc-400">Deal Value</span>
                  <span className="font-medium text-slate-900 dark:text-zinc-100">
                    {formatCompactMoney(selected.deal.dealValue, selected.deal.currency)}
                  </span>
                </div>
              </div>
            )}

            {scope === 'broker' && matchedLeads.length > 0 && onSendWhatsAppPitch && (() => {
              const pitchText = `*${p.title}*\n${p.community}, ${p.city} | ${p.propertyType}\nCarpet: ${p.carpetAreaSqFt || p.builtUpAreaSqFt} sq.ft\nPrice: ${formatCompactMoney(p.price, p.currency)}\nInteractive Card: ${propUrl}`;
              return (
                <div className="p-3 rounded-xl bg-amber-500/8 dark:bg-amber-500/10 border border-amber-500/20 space-y-2">
                  <div className="text-[11.5px] font-semibold text-amber-800 dark:text-amber-300">
                    Matched Buyers ({matchedLeads.length})
                  </div>
                  <div className="space-y-1.5">
                    {matchedLeads.slice(0, 3).map((buyer) => (
                      <div key={buyer._id} className="flex items-center justify-between gap-2 text-[11.5px]">
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 dark:text-zinc-100 truncate">
                            {buyer.fullName || buyer.name}
                          </div>
                          <div className="text-slate-600 dark:text-zinc-400 truncate tabular-nums">
                            {buyer.rating || 'Warm'} · {buyer.stage}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onSendWhatsAppPitch(`Hi ${buyer.fullName || buyer.name},\n${pitchText}`, buyer.phone)}
                          aria-label={`Send WhatsApp pitch to ${buyer.fullName || buyer.name}`}
                          data-tahoe-tooltip="Pitch on WhatsApp"
                          className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11.5px] font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <Send className="w-3 h-3" />
                          <span>Pitch</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            <div className="space-y-2">
              {selected.deal && onOpenDeals && (
                <button
                  type="button"
                  onClick={onOpenDeals}
                  className={`${RE_BTN_PRIMARY} w-full`}
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  <span>View Deal · {selected.deal.dealNumber}</span>
                </button>
              )}
              {scope === 'broker' && onCreateDealFromProperty && !selected.deal && p.status !== 'Sold' && p.status !== 'Rented' && (
                <button
                  type="button"
                  onClick={() => onCreateDealFromProperty(p)}
                  className={`${RE_BTN_PRIMARY} w-full`}
                >
                  <FileCheck className="w-3.5 h-3.5" />
                  <span>Create Deal</span>
                </button>
              )}
              {scope === 'broker' && onBookSiteVisit && p.status !== 'Sold' && p.status !== 'Rented' && (
                <button
                  type="button"
                  onClick={() => onBookSiteVisit({ targetTitle: p.title })}
                  className={`${RE_BTN_SECONDARY} w-full`}
                >
                  <Calendar className="w-3.5 h-3.5" /> Schedule Site Visit
                </button>
              )}
              {scope === 'broker' && (onSendWhatsAppPitch || onCopyWhatsAppPitch) && (() => {
                const pitchText = `*${p.title}*\n${p.community}, ${p.city} | ${p.propertyType}\nCarpet: ${p.carpetAreaSqFt || p.builtUpAreaSqFt} sq.ft\nPrice: ${formatCompactMoney(p.price, p.currency)}\nInteractive Card: ${propUrl}`;
                return (
                  <div className="grid grid-cols-2 gap-2">
                    {onSendWhatsAppPitch && (
                      <button
                        type="button"
                        onClick={() => onSendWhatsAppPitch(pitchText)}
                        className={RE_BTN_SECONDARY}
                      >
                        <MessageSquare className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> WhatsApp Pitch
                      </button>
                    )}
                    {onCopyWhatsAppPitch && (
                      <button
                        type="button"
                        onClick={() => onCopyWhatsAppPitch(pitchText)}
                        className={RE_BTN_SECONDARY}
                      >
                        <Copy className="w-3.5 h-3.5" /> Copy Pitch
                      </button>
                    )}
                  </div>
                );
              })()}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onShareSingleLink(propUrl)}
                  className={selected.deal && onOpenDeals ? RE_BTN_SECONDARY : RE_BTN_PRIMARY}
                >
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
