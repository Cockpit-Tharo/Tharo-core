'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Car,
  Check,
  Clock,
  FileText,
  Loader2,
  MessageCircle,
  Plane,
  Save,
  Train,
  X,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import {
  SALON_MOBILE_CARD_GRID_CLASS,
  SALON_STANDARD_GRID_COLS_CLASS,
  SalonEmptyState,
  SalonSortableHeader,
} from '@/components/salon/shared/SalonToolbarPrimitives';
import {
  SalonSemanticAtlas,
  SalonZoomCanvas,
  type SalonAtlasItem,
} from '@/components/salon/shared/SalonSemanticAtlas';
import {
  getSalonTableIconBtnClass,
  SalonInspectorKvRow,
  SalonViewActionButton,
} from '@/components/salon/shared/SalonInspectorPrimitives';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import {
  pluralize,
  WEDDING_SLATE_INPUT_CLASS,
} from './WeddingFormControls';
import {
  formatGuestSide,
  getWeddingStatusClass,
  type WeddingStatusTone,
} from './WeddingStatusTheme';
import {
  useWeddingRowExpandState,
  WeddingExpandableCell,
  WeddingFoldedColumnBlock,
  WeddingMetaPipeRow,
  WeddingRowExpandButton,
} from './WeddingCompactListRow';

export type GuestTravelBucket = 'confirmed' | 'pending' | 'declined';
export type GuestTravelBucketFilter = 'all' | GuestTravelBucket;
export type GuestTravelSortKey = 'time_asc' | 'time_desc' | 'name_asc' | 'status';

export interface GuestTravelManifestRow {
  rowKey: string;
  householdId: string;
  householdName: string;
  salutation?: string;
  primaryPhoneE164?: string;
  side: string;
  guestOrigin?: string;
  rsvpStatus: 'confirmed' | 'pending' | 'declined';
  needsPickup: 'unknown' | 'yes' | 'self_arranged' | 'not_needed';
  pickupBucket: GuestTravelBucket;
  bucketReason:
    | 'assigned'
    | 'ready_to_assign'
    | 'flight_details_pending'
    | 'pickup_intent_pending'
    | 'rsvp_pending'
    | 'self_arranged'
    | 'not_needed'
    | 'rsvp_declined';
  direction: 'arrival' | 'departure';
  partyCount: number;
  memberId?: string;
  memberName?: string;
  isSplitMemberLeg?: boolean;
  travelLegId?: string;
  hasTravelTiming: boolean;
  mode?: string;
  carrierCode?: string;
  scheduledTime?: string | null;
  originCity?: string;
  destinationCity?: string;
  terminalOrStation?: string;
  pnrOrBookingRef?: string;
  pickupStatus?: string;
  assignedBatchId?: string | null;
  assignedVehicleLabel?: string | null;
  assignedDriverName?: string | null;
  assignedDriverPhoneE164?: string | null;
  assignedBatchStatus?: string | null;
  ticketAttachmentsCount: number;
  ocrPendingCount: number;
  whatsappOptOut: boolean;
  oppositeDirectionSummary?: {
    hasTiming: boolean;
    carrierCode?: string;
    scheduledTime?: string;
  };
  members: Array<{ _id: string; fullName: string }>;
  allLegs: Array<{
    _id?: string;
    direction: 'arrival' | 'departure';
    mode?: string;
    carrierCode?: string;
    arrivalTime?: string;
    departureTime?: string;
    originCity?: string;
    destinationCity?: string;
    terminalOrStation?: string;
    pnrOrBookingRef?: string;
    memberId?: string;
  }>;
}

export interface GuestTravelCounts {
  total: number;
  confirmed: number;
  pending: number;
  declined: number;
  readyToAssign: number;
  assigned: number;
  detailsMissing: number;
}

export function formatGuestTravelOriginLabel(origin?: string): string {
  const clean = String(origin || '').toLowerCase();
  if (clean === 'local') return 'Native';
  if (clean === 'nri') return 'NRI';
  return 'Domestic';
}

export function formatTravelDateTime(iso: string | Date | null | undefined, timeZone: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: timeZone || 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(d);
  } catch {
    return d.toLocaleString();
  }
}

export function getPickupReadinessMeta(row: GuestTravelManifestRow): {
  label: string;
  subLabel: string;
  tone: WeddingStatusTone;
  subToneClass: string;
} {
  switch (row.bucketReason) {
    case 'assigned':
      return {
        label: 'Confirmed',
        subLabel: 'Pickup Assigned',
        tone: 'emerald',
        subToneClass: 'text-emerald-700 dark:text-emerald-300',
      };
    case 'ready_to_assign':
      return {
        label: 'Confirmed',
        subLabel: 'Ready for Vehicle',
        tone: 'emerald',
        subToneClass: 'text-teal-700 dark:text-teal-300',
      };
    case 'flight_details_pending':
      return {
        label: 'Pending',
        subLabel: 'Timing Missing',
        tone: 'amber',
        subToneClass: 'text-amber-700 dark:text-amber-300',
      };
    case 'pickup_intent_pending':
      return {
        label: 'Pending',
        subLabel: 'Pickup Reply Pending',
        tone: 'neutral',
        subToneClass: 'text-slate-600 dark:text-zinc-400',
      };
    case 'rsvp_pending':
      return {
        label: 'Pending',
        subLabel: 'RSVP Pending',
        tone: 'neutral',
        subToneClass: 'text-slate-600 dark:text-zinc-400',
      };
    case 'self_arranged':
      return {
        label: 'Declined',
        subLabel: 'Own Transport',
        tone: 'neutral',
        subToneClass: 'text-slate-600 dark:text-zinc-400',
      };
    case 'not_needed':
      return {
        label: 'Declined',
        subLabel: 'No Pickup Needed',
        tone: 'neutral',
        subToneClass: 'text-slate-600 dark:text-zinc-400',
      };
    case 'rsvp_declined':
    default:
      return {
        label: 'Declined',
        subLabel: 'RSVP Declined',
        tone: 'rose',
        subToneClass: 'text-rose-700 dark:text-rose-300',
      };
  }
}

function getTzParts(date: Date, timeZone: string) {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone: timeZone || 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const map: Record<string, string> = {};
  for (const part of dtf.formatToParts(date)) {
    if (part.type !== 'literal') map[part.type] = part.value;
  }
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour === '24' ? '0' : map.hour),
    minute: Number(map.minute),
    second: Number(map.second || '0'),
  };
}

export function toDatetimeLocalInTz(iso: string | null | undefined, timeZone: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  try {
    const p = getTzParts(d, timeZone);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
  } catch {
    return '';
  }
}

export function fromDatetimeLocalInTz(localStr: string, timeZone: string): string | null {
  const trimmed = localStr.trim();
  if (!trimmed) return null;
  const m = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return null;
  const [, yy, mm, dd, hh, min] = m;
  const targetUtcMs = Date.UTC(Number(yy), Number(mm) - 1, Number(dd), Number(hh), Number(min), 0);
  // Compute timezone offset around targetUtcMs iteratively for DST-free accuracy
  let guess = new Date(targetUtcMs);
  for (let i = 0; i < 2; i++) {
    const p = getTzParts(guess, timeZone);
    const zonedAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, 0);
    const diff = targetUtcMs - zonedAsUtc;
    guess = new Date(guess.getTime() + diff);
  }
  return Number.isNaN(guess.getTime()) ? null : guess.toISOString();
}

export function getActiveAssignableVehicles(vehicles: any[]): any[] {
  return (vehicles || []).filter((v) =>
    ['scheduled', 'en_route'].includes(String(v?.status || 'scheduled').toLowerCase())
  );
}

export function formatVehicleOptionLabel(
  v: any,
  hhMemberCountById?: Map<string, number>
): string {
  const label = v?.vehicleLabel || v?.batchLabel || 'Vehicle';
  const defaultCap = String(v?.vehicleType || '').toLowerCase() === 'sedan' ? 4 : 6;
  const cap = Number(v?.capacity || defaultCap);
  const stops = Array.isArray(v?.memberStops) ? v.memberStops : [];
  const usedPax = stops.reduce(
    (sum: number, st: any) =>
      sum + (Number(st?.paxCount) || hhMemberCountById?.get(String(st?.householdId)) || 1),
    0
  );
  const diff = cap - usedPax;
  if (diff > 0) return `${label} (${diff} ${pluralize(diff, 'seat')} left)`;
  if (diff === 0) return `${label} (Full)`;
  return `${label} (Over by ${Math.abs(diff)})`;
}

export interface WeddingGuestTravelPanelProps {
  rows: GuestTravelManifestRow[];
  pagedRows: GuestTravelManifestRow[];
  direction: 'arrival' | 'departure';
  viewMode: 'table' | 'grid' | 'atlas';
  pageSize: number;
  venueTimezone: string;
  availableVehicles: any[];
  hhMemberCountById?: Map<string, number>;
  selectedRowKeys: string[];
  selectedInspectKey: string | null;
  isInspectorOpen: boolean;
  isReadOnly?: boolean;
  busy?: boolean;
  onToggleRowKey: (rowKey: string) => void;
  onToggleSelectPage: (keys: string[]) => void;
  onInspectRow: (row: GuestTravelManifestRow) => void;
  onViewVehicle: (batchId: string) => void;
  onQuickAssignVehicle: (householdId: string, batchId: string, memberId?: string) => void;
  onOpenWabaReminder: (householdIds: string[]) => void;
  onSortBy: (nextSort: GuestTravelSortKey) => void;
  sortBy: GuestTravelSortKey;
  onAtlasSelectItem: (item: SalonAtlasItem, targetPage: number) => void;
  onAtlasFocusGroup: (groupKey: string) => void;
  onExitAtlas: () => void;
  onResetFilters: () => void;
  totalUnfilteredCount: number;
}

export const WeddingGuestTravelPanel: React.FC<WeddingGuestTravelPanelProps> = ({
  rows,
  pagedRows,
  direction,
  viewMode,
  pageSize,
  venueTimezone,
  availableVehicles,
  hhMemberCountById,
  selectedRowKeys,
  selectedInspectKey,
  isInspectorOpen,
  isReadOnly = false,
  busy = false,
  onToggleRowKey,
  onToggleSelectPage,
  onInspectRow,
  onViewVehicle,
  onQuickAssignVehicle,
  onOpenWabaReminder,
  onSortBy,
  sortBy,
  onAtlasSelectItem,
  onAtlasFocusGroup,
  onExitAtlas,
  onResetFilters,
  totalUnfilteredCount,
}) => {
  const dirLabel = direction === 'departure' ? 'Departure' : 'Arrival';
  const assignableVehicles = getActiveAssignableVehicles(availableVehicles);
  const pageKeys = pagedRows.map((r) => r.rowKey);
  const rowExpand = useWeddingRowExpandState();
  const allPageSelected =
    pageKeys.length > 0 && pageKeys.every((k) => selectedRowKeys.includes(k));

  const atlasItems: SalonAtlasItem[] = rows.map((r, index) => {
    const readiness = getPickupReadinessMeta(r);
    return {
      id: r.rowKey,
      index,
      title: `${r.salutation ? `${r.salutation} ` : ''}${r.householdName}`,
      subtitle: r.hasTravelTiming
        ? `${r.carrierCode || 'Travel'} · ${formatTravelDateTime(r.scheduledTime, venueTimezone)}`
        : readiness.subLabel,
      metric: r.assignedVehicleLabel || `${r.partyCount} ${pluralize(r.partyCount, 'guest')}`,
      domainGroup: `${readiness.label} · ${readiness.subLabel}`,
      statusLabel: r.assignedVehicleLabel || readiness.subLabel,
      statusBadgeClass: getWeddingStatusClass(readiness.tone),
      dateValue: r.scheduledTime || undefined,
      isSelected: selectedInspectKey === r.rowKey && isInspectorOpen,
    };
  });

  if (totalUnfilteredCount === 0) {
    return (
      <SalonEmptyState
        icon={<Plane className="w-5 h-5" />}
        title="No guest families added yet"
        hint="Add families in Households & CSV or approve WhatsApp RSVPs to manage their arrivals and departures here."
      />
    );
  }

  if (rows.length === 0) {
    return (
      <SalonEmptyState
        icon={<Plane className="w-5 h-5" />}
        title="No guest travel records match filters"
        hint="Try resetting filters to view all families and travel requests."
        secondaryLabel="Reset Filters"
        onSecondaryAction={onResetFilters}
      />
    );
  }

  if (viewMode === 'atlas') {
    return (
      <SalonSemanticAtlas
        layoutId={`wedding-pickups-travel-atlas-${direction}`}
        domainLabel="Readiness"
        gridPageSize={pageSize}
        items={atlasItems}
        onSelectItem={onAtlasSelectItem}
        onFocusGroup={onAtlasFocusGroup}
        onExitAtlas={onExitAtlas}
      />
    );
  }

  return (
    <>
      {viewMode === 'table' && (
        <div className="@container hidden lg:flex h-fit max-h-full flex-col rounded-2xl salon-tahoe-table-shell overflow-hidden min-w-0 w-full">
          <div className="overflow-x-hidden flex-initial min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
            <table data-tahoe-grid-table="true" className="w-full table-fixed border-collapse text-xs">
              <thead className="sticky top-0 z-20">
                <tr>
                  <th className="w-11 py-2.5 px-2 text-center">
                    {!isReadOnly && (
                      <button
                        type="button"
                        aria-label={allPageSelected ? 'Deselect visible families' : 'Select visible families'}
                        onClick={() => onToggleSelectPage(pageKeys)}
                        className="tahoe-touch-target relative inline-flex items-center justify-center w-6 h-6 rounded-md cursor-pointer"
                      >
                        <span
                          className={`w-4 h-4 rounded-[5px] border flex items-center justify-center transition-colors ${
                            allPageSelected
                              ? 'bg-teal-600 border-teal-600 text-white'
                              : 'bg-white/90 dark:bg-[#17181b] border-slate-300 dark:border-white/25'
                          }`}
                        >
                          {allPageSelected && <Check className="w-3 h-3 stroke-[2.5]" />}
                        </span>
                      </button>
                    )}
                  </th>
                  <th className="py-2.5 px-3 text-left text-[11px] font-semibold">
                    <SalonSortableHeader
                      label="Guest Family"
                      active={sortBy === 'name_asc'}
                      direction={sortBy === 'name_asc' ? 'asc' : null}
                      onClick={() => onSortBy('name_asc')}
                    />
                  </th>
                  <th className="hidden @[620px]:table-cell w-[18%] py-2.5 px-2 text-center text-[11px] font-semibold">
                    <SalonSortableHeader
                      label="Travel & RSVP"
                      active={sortBy === 'status'}
                      direction={sortBy === 'status' ? 'asc' : null}
                      onClick={() => onSortBy('status')}
                    />
                  </th>
                  <th className="hidden @[780px]:table-cell w-[17%] py-2.5 px-2 text-center text-[11px] font-semibold">
                    <SalonSortableHeader
                      label={`${dirLabel} Time`}
                      active={sortBy === 'time_asc' || sortBy === 'time_desc'}
                      direction={sortBy === 'time_desc' ? 'desc' : sortBy === 'time_asc' ? 'asc' : null}
                      onClick={() => onSortBy(sortBy === 'time_asc' ? 'time_desc' : 'time_asc')}
                    />
                  </th>
                  <th className="hidden @[900px]:table-cell w-[21%] py-2.5 px-2 text-center text-[11px] font-semibold">
                    Assigned Vehicle
                  </th>
                  <th className="w-[122px] py-2.5 px-2 text-center text-[11px] font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pagedRows.map((row) => {
                  const readiness = getPickupReadinessMeta(row);
                  const isChecked = selectedRowKeys.includes(row.rowKey);
                  const isSelected = selectedInspectKey === row.rowKey && isInspectorOpen;
                  const isExpanded = rowExpand.isRowExpanded(row.rowKey);
                  const canExpand = rowExpand.canRowExpand(row.rowKey);
                  const tdAlign = isExpanded ? 'align-top' : 'align-middle';
                  const canRemind = !isReadOnly && row.rsvpStatus !== 'declined' && !row.whatsappOptOut;
                  const renderVehicleControl = (compactInline = false) => {
                    if (row.assignedBatchId) {
                      return (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onViewVehicle(String(row.assignedBatchId));
                          }}
                          className={`inline-flex ${
                            compactInline ? 'flex-row gap-1.5 py-1 px-2' : 'flex-col gap-0.5 px-2.5 py-1'
                          } items-center rounded-xl bg-teal-50/90 dark:bg-teal-950/35 border border-teal-500/20 hover:border-teal-500/45 transition cursor-pointer max-w-full`}
                        >
                          <span className="text-[11px] font-semibold text-teal-800 dark:text-teal-200 whitespace-normal break-words leading-tight">
                            {row.assignedVehicleLabel || 'Assigned Vehicle'}
                          </span>
                          {row.assignedDriverName && (
                            <span className="text-[10px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-tight">
                              {compactInline ? `| ${row.assignedDriverName}` : row.assignedDriverName}
                            </span>
                          )}
                        </button>
                      );
                    }
                    if (!isReadOnly && row.pickupBucket !== 'declined' && assignableVehicles.length > 0) {
                      return (
                        <div className={compactInline ? 'w-full max-w-[200px]' : 'w-full max-w-[164px] mx-auto'}>
                          <SalonSelect
                            aria-label={`Assign vehicle for ${row.householdName}`}
                            disabled={busy}
                            value=""
                            onChange={(e) => {
                              if (!e.target.value) return;
                              onQuickAssignVehicle(row.householdId, e.target.value, row.memberId);
                            }}
                            className={`w-full ${
                              compactInline ? 'h-7' : 'h-8'
                            } rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-xs`}
                          >
                            <option value="">Assign vehicle...</option>
                            {assignableVehicles.map((v: any) => (
                              <option key={String(v._id)} value={String(v._id)}>
                                {formatVehicleOptionLabel(v, hhMemberCountById)}
                              </option>
                            ))}
                          </SalonSelect>
                        </div>
                      );
                    }
                    return (
                      <span className="text-[11px] text-slate-400 dark:text-zinc-500">
                        {compactInline ? 'No vehicle assigned' : '—'}
                      </span>
                    );
                  };
                  const timingDetailSegments = [
                    row.carrierCode || (row.mode ? row.mode.toUpperCase() : 'Travel'),
                    row.terminalOrStation
                      ? row.terminalOrStation
                      : row.originCity
                      ? `From ${row.originCity}`
                      : row.destinationCity
                      ? `To ${row.destinationCity}`
                      : null,
                  ];

                  return (
                    <tr
                      key={row.rowKey}
                      data-salon-selected={isSelected ? 'true' : undefined}
                      onClick={() => onInspectRow(row)}
                      className={`cursor-pointer ${isSelected ? 'salon-row-selected' : ''}`}
                    >
                      <td
                        className={`py-2.5 px-2 ${tdAlign} text-center`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {!isReadOnly && (
                          <button
                            type="button"
                            aria-label={`Select ${row.householdName}`}
                            onClick={() => onToggleRowKey(row.rowKey)}
                            className="tahoe-touch-target relative inline-flex items-center justify-center w-6 h-6 rounded-md cursor-pointer"
                          >
                            <span
                              className={`w-4 h-4 rounded-[5px] border flex items-center justify-center transition-colors ${
                                isChecked
                                  ? 'bg-teal-600 border-teal-600 text-white'
                                  : 'bg-white/90 dark:bg-[#17181b] border-slate-300 dark:border-white/25'
                              }`}
                            >
                              {isChecked && <Check className="w-3 h-3 stroke-[2.5]" />}
                            </span>
                          </button>
                        )}
                      </td>

                      <td className={`py-2.5 px-3 ${tdAlign} text-left min-w-0`}>
                        <WeddingExpandableCell
                          rowKey={row.rowKey}
                          expanded={isExpanded}
                          onCanExpandChange={rowExpand.reportCanExpand}
                        >
                          <p className="font-semibold text-slate-900 dark:text-white leading-snug whitespace-normal break-words">
                            {row.salutation ? `${row.salutation} ` : ''}
                            {row.householdName}
                          </p>
                          {row.isSplitMemberLeg && row.memberName && (
                            <p className="text-[11px] font-medium text-teal-700 dark:text-teal-300 whitespace-normal break-words">
                              Traveller: {row.memberName}
                            </p>
                          )}
                          <WeddingMetaPipeRow
                            as="p"
                            className="text-[11px] text-slate-500 dark:text-zinc-400"
                            segments={[
                              formatGuestSide(row.side),
                              `${row.partyCount} ${pluralize(row.partyCount, 'guest')}`,
                              row.guestOrigin ? formatGuestTravelOriginLabel(row.guestOrigin) : null,
                            ]}
                          />
                          <WeddingFoldedColumnBlock
                            className="mt-1"
                            entries={[
                              {
                                columnLabel: 'Travel & RSVP',
                                visibleWhenClass: '@[620px]:hidden',
                                content: (
                                  <WeddingMetaPipeRow
                                    as="span"
                                    segments={[
                                      readiness.label,
                                      readiness.subLabel,
                                      row.ticketAttachmentsCount > 0
                                        ? `${row.ticketAttachmentsCount} ${pluralize(row.ticketAttachmentsCount, 'ticket')}`
                                        : row.ocrPendingCount > 0
                                        ? 'OCR pending'
                                        : null,
                                    ]}
                                  />
                                ),
                              },
                              {
                                columnLabel: `${dirLabel} Time`,
                                visibleWhenClass: '@[780px]:hidden',
                                className: 'tabular-nums text-slate-500 dark:text-zinc-400',
                                content: row.hasTravelTiming ? (
                                  <WeddingMetaPipeRow
                                    as="span"
                                    segments={[
                                      formatTravelDateTime(row.scheduledTime, venueTimezone),
                                      ...timingDetailSegments,
                                    ]}
                                  />
                                ) : (
                                  <span>
                                    Not shared yet
                                    {row.oppositeDirectionSummary?.hasTiming
                                      ? ` | ${direction === 'arrival' ? 'Departure' : 'Arrival'}: ${
                                          row.oppositeDirectionSummary.carrierCode || 'Shared'
                                        }`
                                      : ''}
                                  </span>
                                ),
                              },
                            ]}
                          />
                        </WeddingExpandableCell>

                        {/* Interactive Assigned Vehicle control stays outside line-clamp so select box never clips */}
                        <div className="@[900px]:hidden mt-1.5 flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                          <span className="text-[11px] font-medium text-slate-700 dark:text-zinc-200 shrink-0">
                            Assigned Vehicle:
                          </span>
                          {renderVehicleControl(true)}
                        </div>
                      </td>

                      <td className={`hidden @[620px]:table-cell py-2.5 px-2 ${tdAlign} text-center`}>
                        <div className="inline-flex flex-col items-center gap-0.5 max-w-full">
                          <span className={getWeddingStatusClass(readiness.tone)}>
                            {readiness.label}
                          </span>
                          <span className={`text-[10.5px] font-medium whitespace-normal break-words leading-tight ${readiness.subToneClass}`}>
                            {readiness.subLabel}
                          </span>
                          {(row.ticketAttachmentsCount > 0 || row.ocrPendingCount > 0) && (
                            <span className="inline-flex items-center gap-1 text-[10px] text-slate-500 dark:text-zinc-400">
                              <FileText className="w-2.5 h-2.5" />
                              <span>
                                {row.ticketAttachmentsCount > 0
                                  ? `${row.ticketAttachmentsCount} ${pluralize(row.ticketAttachmentsCount, 'ticket')}`
                                  : 'OCR pending'}
                              </span>
                            </span>
                          )}
                        </div>
                      </td>

                      <td className={`hidden @[780px]:table-cell py-2.5 px-2 ${tdAlign} text-center tabular-nums`}>
                        {row.hasTravelTiming ? (
                          <div className="space-y-0.5">
                            <p className="font-semibold text-slate-800 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                              {formatTravelDateTime(row.scheduledTime, venueTimezone)}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-zinc-400 inline-flex flex-wrap items-center justify-center gap-1 whitespace-normal break-words leading-snug">
                              {row.mode === 'train' ? (
                                <Train className="w-3 h-3 shrink-0" />
                              ) : (
                                <Plane className="w-3 h-3 shrink-0" />
                              )}
                              <WeddingMetaPipeRow as="span" segments={timingDetailSegments} />
                            </p>
                          </div>
                        ) : (
                          <div className="space-y-0.5">
                            <span className="text-[11px] text-slate-400 dark:text-zinc-500">
                              Not shared yet
                            </span>
                            {row.oppositeDirectionSummary?.hasTiming && (
                              <p className="text-[10px] text-slate-400 dark:text-zinc-500 whitespace-normal break-words">
                                {direction === 'arrival' ? 'Departure' : 'Arrival'}:{' '}
                                {row.oppositeDirectionSummary.carrierCode || 'Shared'}
                              </p>
                            )}
                          </div>
                        )}
                      </td>

                      <td
                        className={`hidden @[900px]:table-cell py-2.5 px-2 ${tdAlign} text-center`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {renderVehicleControl(false)}
                      </td>

                      <td
                        className={`py-2.5 px-2 ${tdAlign} text-center`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-center gap-1 whitespace-nowrap">
                          {canRemind && (
                            <button
                              type="button"
                              aria-label={`Send WhatsApp travel reminder to ${row.householdName}`}
                              data-tahoe-tooltip="WhatsApp Travel Reminder"
                              onClick={() => onOpenWabaReminder([row.householdId])}
                              className={getSalonTableIconBtnClass('teal')}
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <WeddingRowExpandButton
                            expanded={isExpanded}
                            canExpand={canExpand}
                            onToggle={() => rowExpand.toggleRowExpand(row.rowKey)}
                            rowLabel={row.householdName}
                          />
                          <SalonViewActionButton
                            onClick={(e) => {
                              e.stopPropagation();
                              onInspectRow(row);
                            }}
                            isSelected={isSelected}
                            tooltip="Inspect & edit travel details"
                            label={`View travel details for ${row.householdName}`}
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
      )}

      <SalonZoomCanvas
        modeKey={`wedding-pickups-travel-${direction}`}
        className={viewMode === 'table' ? 'lg:hidden' : ''}
      >
        <div className={viewMode === 'grid' ? SALON_STANDARD_GRID_COLS_CLASS : SALON_MOBILE_CARD_GRID_CLASS}>
          {pagedRows.map((row) => {
            const readiness = getPickupReadinessMeta(row);
            const isChecked = selectedRowKeys.includes(row.rowKey);
            const isSelected = selectedInspectKey === row.rowKey && isInspectorOpen;
            const canRemind = !isReadOnly && row.rsvpStatus !== 'declined' && !row.whatsappOptOut;

            return (
              <article
                key={row.rowKey}
                data-salon-selected={isSelected ? 'true' : undefined}
                onClick={() => onInspectRow(row)}
                className={`h-full salon-tahoe-grid-card rounded-2xl p-4 flex flex-col justify-between gap-3 cursor-pointer ${
                  isSelected ? 'salon-card-selected' : ''
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      {!isReadOnly && (
                        <button
                          type="button"
                          aria-label={`Select ${row.householdName}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleRowKey(row.rowKey);
                          }}
                          className="tahoe-touch-target relative mt-0.5 inline-flex items-center justify-center w-5 h-5 rounded-md cursor-pointer shrink-0"
                        >
                          <span
                            className={`w-4 h-4 rounded-[5px] border flex items-center justify-center transition-colors ${
                              isChecked
                                ? 'bg-teal-600 border-teal-600 text-white'
                                : 'bg-white/90 dark:bg-[#17181b] border-slate-300 dark:border-white/25'
                            }`}
                          >
                            {isChecked && <Check className="w-3 h-3 stroke-[2.5]" />}
                          </span>
                        </button>
                      )}
                      <div className="min-w-0">
                        <h4 className="text-[13.5px] font-semibold text-slate-900 dark:text-white leading-snug break-words">
                          {row.salutation ? `${row.salutation} ` : ''}
                          {row.householdName}
                        </h4>
                        {row.isSplitMemberLeg && row.memberName && (
                          <p className="text-[11px] font-medium text-teal-700 dark:text-teal-300">
                            Traveller: {row.memberName}
                          </p>
                        )}
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                          {formatGuestSide(row.side)} · {row.partyCount} {pluralize(row.partyCount, 'guest')}
                          {row.guestOrigin ? ` · ${formatGuestTravelOriginLabel(row.guestOrigin)}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-0.5 shrink-0">
                      <span className={getWeddingStatusClass(readiness.tone)}>
                        {readiness.label}
                      </span>
                      <span className={`text-[10.5px] font-medium whitespace-nowrap ${readiness.subToneClass}`}>
                        {readiness.subLabel}
                      </span>
                    </div>
                  </div>

                  {/* Timing Well */}
                  <div className="salon-tahoe-inset-well rounded-xl p-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-teal-600 dark:text-teal-400" />
                        <span>{dirLabel} Timing</span>
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                        {row.hasTravelTiming
                          ? formatTravelDateTime(row.scheduledTime, venueTimezone)
                          : 'Not shared'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                      {row.hasTravelTiming
                        ? `${row.carrierCode || (row.mode || 'Confirmed').toUpperCase()}${
                            row.terminalOrStation
                              ? ` · ${row.terminalOrStation}`
                              : row.originCity
                              ? ` · From ${row.originCity}`
                              : row.destinationCity
                              ? ` · To ${row.destinationCity}`
                              : ''
                          }`
                        : row.pickupBucket === 'declined'
                        ? readiness.subLabel
                        : 'Timing not shared yet'}
                    </p>
                  </div>

                  {/* Assigned Vehicle OR Inline Quick Assign */}
                  <div onClick={(e) => e.stopPropagation()}>
                    {row.assignedBatchId ? (
                      <button
                        type="button"
                        onClick={() => onViewVehicle(String(row.assignedBatchId))}
                        className="w-full rounded-xl px-2.5 py-2 bg-teal-50/85 dark:bg-teal-950/30 border border-teal-500/20 flex items-center justify-between gap-2 text-left cursor-pointer"
                      >
                        <span className="text-xs font-semibold text-teal-800 dark:text-teal-200 inline-flex items-center gap-1.5 truncate">
                          <Car className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{row.assignedVehicleLabel || 'Assigned Vehicle'}</span>
                        </span>
                        <span className="text-[11px] text-slate-600 dark:text-zinc-300 shrink-0">
                          {row.assignedDriverName || 'View'}
                        </span>
                      </button>
                    ) : !isReadOnly &&
                      row.pickupBucket !== 'declined' &&
                      assignableVehicles.length > 0 ? (
                      <SalonSelect
                        aria-label={`Assign vehicle for ${row.householdName}`}
                        disabled={busy}
                        value=""
                        onChange={(e) => {
                          if (!e.target.value) return;
                          onQuickAssignVehicle(row.householdId, e.target.value, row.memberId);
                        }}
                        className="w-full h-9 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                      >
                        <option value="">Assign vehicle...</option>
                        {assignableVehicles.map((v: any) => (
                          <option key={String(v._id)} value={String(v._id)}>
                            {formatVehicleOptionLabel(v, hhMemberCountById)}
                          </option>
                        ))}
                      </SalonSelect>
                    ) : null}
                  </div>
                </div>

                <div className="mt-auto pt-2.5 border-t border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-500 dark:text-zinc-400 truncate">
                    {row.ticketAttachmentsCount > 0 || row.ocrPendingCount > 0 ? (
                      <span className="inline-flex items-center gap-1">
                        <FileText className="w-3 h-3 shrink-0" />
                        <span>
                          {row.ticketAttachmentsCount > 0
                            ? `${row.ticketAttachmentsCount} ${pluralize(row.ticketAttachmentsCount, 'ticket')}`
                            : 'OCR pending'}
                        </span>
                      </span>
                    ) : (
                      `${dirLabel} leg`
                    )}
                  </span>
                  <div
                    className="inline-flex items-center gap-1.5 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {canRemind && (
                      <button
                        type="button"
                        aria-label={`WhatsApp reminder for ${row.householdName}`}
                        data-tahoe-tooltip="WhatsApp Travel Reminder"
                        onClick={() => onOpenWabaReminder([row.householdId])}
                        className={getSalonTableIconBtnClass('teal')}
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <SalonViewActionButton
                      onClick={(e) => {
                        e.stopPropagation();
                        onInspectRow(row);
                      }}
                      isSelected={isSelected}
                      tooltip="Inspect & edit travel details"
                      label={`Inspect ${row.householdName}`}
                    />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </SalonZoomCanvas>
    </>
  );
};

export interface WeddingGuestTravelInspectorProps {
  weddingId: string;
  row: GuestTravelManifestRow;
  venueTimezone: string;
  availableVehicles: any[];
  hhMemberCountById?: Map<string, number>;
  isReadOnly?: boolean;
  onClose: () => void;
  onSaved: (noticeText: string) => Promise<void> | void;
  onViewVehicle: (batchId: string) => void;
  onOpenWabaReminder: (householdIds: string[]) => void;
  onQuickAssignVehicle: (householdId: string, batchId: string, memberId?: string) => void;
}

export const WeddingGuestTravelInspector: React.FC<WeddingGuestTravelInspectorProps> = ({
  weddingId,
  row,
  venueTimezone,
  availableVehicles,
  hhMemberCountById,
  isReadOnly = false,
  onClose,
  onSaved,
  onViewVehicle,
  onOpenWabaReminder,
  onQuickAssignVehicle,
}) => {
  const readiness = getPickupReadinessMeta(row);
  const arrivalLeg = row.allLegs.find((l) => l.direction === 'arrival');
  const departureLeg = row.allLegs.find((l) => l.direction === 'departure');

  const [needsPickup, setNeedsPickup] = useState<'unknown' | 'yes' | 'self_arranged' | 'not_needed'>(
    row.needsPickup || 'unknown'
  );
  const [arrMode, setArrMode] = useState(arrivalLeg?.mode || 'flight');
  const [arrCarrier, setArrCarrier] = useState(arrivalLeg?.carrierCode || '');
  const [arrTimeLocal, setArrTimeLocal] = useState(
    toDatetimeLocalInTz(arrivalLeg?.arrivalTime, venueTimezone)
  );
  const [arrOrigin, setArrOrigin] = useState(arrivalLeg?.originCity || '');
  const [arrGate, setArrGate] = useState(arrivalLeg?.terminalOrStation || '');

  const [depMode, setDepMode] = useState(departureLeg?.mode || 'flight');
  const [depCarrier, setDepCarrier] = useState(departureLeg?.carrierCode || '');
  const [depTimeLocal, setDepTimeLocal] = useState(
    toDatetimeLocalInTz(departureLeg?.departureTime, venueTimezone)
  );
  const [depDest, setDepDest] = useState(departureLeg?.destinationCity || '');
  const [depGate, setDepGate] = useState(departureLeg?.terminalOrStation || '');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setNeedsPickup(row.needsPickup || 'unknown');
    const a = row.allLegs.find((l) => l.direction === 'arrival');
    const d = row.allLegs.find((l) => l.direction === 'departure');
    setArrMode(a?.mode || 'flight');
    setArrCarrier(a?.carrierCode || '');
    setArrTimeLocal(toDatetimeLocalInTz(a?.arrivalTime, venueTimezone));
    setArrOrigin(a?.originCity || '');
    setArrGate(a?.terminalOrStation || '');
    setDepMode(d?.mode || 'flight');
    setDepCarrier(d?.carrierCode || '');
    setDepTimeLocal(toDatetimeLocalInTz(d?.departureTime, venueTimezone));
    setDepDest(d?.destinationCity || '');
    setDepGate(d?.terminalOrStation || '');
    setError(null);
  }, [row.rowKey, venueTimezone]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly || saving) return;
    setSaving(true);
    setError(null);
    try {
      const arrivalIso = arrTimeLocal ? fromDatetimeLocalInTz(arrTimeLocal, venueTimezone) : null;
      const departureIso = depTimeLocal ? fromDatetimeLocalInTz(depTimeLocal, venueTimezone) : null;
      const hasArrivalData = Boolean(arrCarrier.trim() || arrivalIso || arrOrigin.trim() || arrGate.trim());
      const hasDepartureData = Boolean(depCarrier.trim() || departureIso || depDest.trim() || depGate.trim());

      await weddingApiFetch(`/planner/weddings/${weddingId}/households/${row.householdId}/travel`, {
        method: 'PATCH',
        body: JSON.stringify({
          needsPickup,
          arrivalLeg: hasArrivalData
            ? {
                mode: arrMode,
                carrierCode: arrCarrier.trim() || undefined,
                arrivalTime: arrivalIso || undefined,
                originCity: arrOrigin.trim() || undefined,
                terminalOrStation: arrGate.trim() || undefined,
              }
            : null,
          departureLeg: hasDepartureData
            ? {
                mode: depMode,
                carrierCode: depCarrier.trim() || undefined,
                departureTime: departureIso || undefined,
                destinationCity: depDest.trim() || undefined,
                terminalOrStation: depGate.trim() || undefined,
              }
            : null,
        }),
      });
      await onSaved(`Updated travel details for ${row.householdName}.`);
    } catch (err: any) {
      setError(err?.message || 'Unable to update family travel details.');
    } finally {
      setSaving(false);
    }
  };

  const canRemind = !isReadOnly && row.rsvpStatus !== 'declined' && !row.whatsappOptOut;

  return (
    <form onSubmit={handleSave} noValidate className="flex flex-col flex-1 min-h-0 overflow-hidden">
      <div className="px-4 pt-3.5 pb-2.5 border-b border-slate-200/75 dark:border-white/[0.08] flex items-start justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h3 className="text-[14px] font-semibold tracking-tight text-slate-900 dark:text-white leading-snug break-words">
            {row.salutation ? `${row.salutation} ` : ''}
            {row.householdName}
          </h3>
          <div className="flex flex-wrap items-center gap-1.5 mt-1">
            <span className={getWeddingStatusClass(readiness.tone)}>{readiness.label}</span>
            <span className={`text-[11px] font-semibold ${readiness.subToneClass}`}>
              {readiness.subLabel}
            </span>
          </div>
        </div>
        <button
          type="button"
          aria-label="Close guest travel inspector"
          data-tahoe-tooltip="Close"
          onClick={onClose}
          className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer shrink-0"
        >
          <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-3 scrollbar-none">
        {error && (
          <div className="rounded-xl bg-rose-50/90 dark:bg-rose-950/35 border border-rose-300/70 dark:border-rose-500/35 px-3 py-2 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Quick Overview & Actions */}
        <div className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
          <SalonInspectorKvRow
            label="Guests & Side"
            value={`${row.partyCount} ${pluralize(row.partyCount, 'guest')} · ${formatGuestSide(row.side)}`}
          />
          {row.primaryPhoneE164 && <SalonInspectorKvRow label="Primary Phone" value={row.primaryPhoneE164} />}
          {(row.ticketAttachmentsCount > 0 || row.ocrPendingCount > 0) && (
            <SalonInspectorKvRow
              label="Uploaded Tickets"
              value={`${row.ticketAttachmentsCount} ${pluralize(row.ticketAttachmentsCount, 'file')}${
                row.ocrPendingCount > 0 ? ` · ${row.ocrPendingCount} OCR waiting review` : ''
              }`}
            />
          )}
          {canRemind && (
            <button
              type="button"
              onClick={() => onOpenWabaReminder([row.householdId])}
              className="w-full h-8 px-3 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-500/25 text-teal-800 dark:text-teal-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-teal-100/80 dark:hover:bg-teal-950/60 transition cursor-pointer mt-1"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Send Travel Reminder via Wedding WhatsApp</span>
            </button>
          )}
        </div>

        {/* Vehicle Assignment Card */}
        <div className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
              Vehicle Assignment ({row.direction === 'departure' ? 'Departure' : 'Arrival'})
            </span>
            {row.assignedBatchId && (
              <button
                type="button"
                onClick={() => onViewVehicle(String(row.assignedBatchId))}
                className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
              >
                Inspect Vehicle
              </button>
            )}
          </div>
          {row.assignedVehicleLabel ? (
            <p className="text-xs font-semibold text-slate-900 dark:text-white">
              {row.assignedVehicleLabel}
              {row.assignedDriverName ? ` · ${row.assignedDriverName}` : ''}
            </p>
          ) : (
            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              No vehicle assigned for this leg yet.
            </p>
          )}
          {!isReadOnly &&
            row.pickupBucket !== 'declined' &&
            (() => {
              const assignableVehicles = getActiveAssignableVehicles(availableVehicles);
              if (assignableVehicles.length === 0) return null;
              return (
                <SalonSelect
                  aria-label="Assign vehicle"
                  value={row.assignedBatchId ? String(row.assignedBatchId) : ''}
                  onChange={(e) => {
                    if (!e.target.value) return;
                    onQuickAssignVehicle(row.householdId, e.target.value, row.memberId);
                  }}
                  className="w-full h-9 rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                >
                  <option value="">
                    {row.assignedBatchId ? 'Reassign to vehicle...' : 'Assign to vehicle...'}
                  </option>
                  {assignableVehicles.map((v: any) => (
                    <option key={String(v._id)} value={String(v._id)}>
                      {formatVehicleOptionLabel(v, hhMemberCountById)}
                    </option>
                  ))}
                </SalonSelect>
              );
            })()}
        </div>

        {/* Manual Travel & Pickup Preference Editor */}
        <div className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1">
              <Plane className="w-3 h-3 text-teal-600 dark:text-teal-400" />
              <span>Pickup &amp; Travel Details</span>
            </span>
            <span className="text-[10.5px] text-slate-400 dark:text-zinc-500">{venueTimezone}</span>
          </div>

          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
              Pickup Preference
            </span>
            <SalonSelect
              aria-label="Pickup preference"
              disabled={isReadOnly}
              value={needsPickup}
              onChange={(e) => setNeedsPickup(e.target.value as any)}
              className="w-full h-9 rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
            >
              <option value="yes">Confirmed · Needs Airport/Station Pickup</option>
              <option value="unknown">Pending · Not Confirmed Yet</option>
              <option value="self_arranged">Declined Pickup · Own Transport</option>
              <option value="not_needed">Declined Pickup · Native / No Pickup Needed</option>
            </SalonSelect>
          </label>

          {/* Arrival Leg */}
          <div className="space-y-2 pt-1 border-t border-slate-200/70 dark:border-white/[0.08]">
            <p className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200">Arrival Leg</p>
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-[10.5px] text-slate-500 dark:text-zinc-400">Mode</span>
                <SalonSelect
                  aria-label="Arrival travel mode"
                  disabled={isReadOnly}
                  value={arrMode}
                  onChange={(e) => setArrMode(e.target.value)}
                  className="w-full h-9 rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs"
                >
                  <option value="flight">Flight</option>
                  <option value="train">Train</option>
                  <option value="self_drive">Car / Road</option>
                  <option value="other">Other</option>
                </SalonSelect>
              </label>
              <label className="block space-y-1">
                <span className="text-[10.5px] text-slate-500 dark:text-zinc-400">Flight / Train No.</span>
                <input
                  type="text"
                  disabled={isReadOnly}
                  value={arrCarrier}
                  onChange={(e) => setArrCarrier(e.target.value)}
                  placeholder="6E-2045 / 12951"
                  className={WEDDING_SLATE_INPUT_CLASS}
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                Arrival Date &amp; Time ({venueTimezone})
              </span>
              <input
                type="datetime-local"
                disabled={isReadOnly}
                value={arrTimeLocal}
                onChange={(e) => setArrTimeLocal(e.target.value)}
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-[10.5px] text-slate-500 dark:text-zinc-400">Origin City</span>
                <input
                  type="text"
                  disabled={isReadOnly}
                  value={arrOrigin}
                  onChange={(e) => setArrOrigin(e.target.value)}
                  placeholder="Mumbai"
                  className={WEDDING_SLATE_INPUT_CLASS}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[10.5px] text-slate-500 dark:text-zinc-400">Airport / Terminal</span>
                <input
                  type="text"
                  disabled={isReadOnly}
                  value={arrGate}
                  onChange={(e) => setArrGate(e.target.value)}
                  placeholder="UDR Terminal 1"
                  className={WEDDING_SLATE_INPUT_CLASS}
                />
              </label>
            </div>
          </div>

          {/* Departure Leg */}
          <div className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-white/[0.08]">
            <p className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200">
              Return / Departure Leg
            </p>
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-[10.5px] text-slate-500 dark:text-zinc-400">Mode</span>
                <SalonSelect
                  aria-label="Departure travel mode"
                  disabled={isReadOnly}
                  value={depMode}
                  onChange={(e) => setDepMode(e.target.value)}
                  className="w-full h-9 rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs"
                >
                  <option value="flight">Flight</option>
                  <option value="train">Train</option>
                  <option value="self_drive">Car / Road</option>
                  <option value="other">Other</option>
                </SalonSelect>
              </label>
              <label className="block space-y-1">
                <span className="text-[10.5px] text-slate-500 dark:text-zinc-400">Flight / Train No.</span>
                <input
                  type="text"
                  disabled={isReadOnly}
                  value={depCarrier}
                  onChange={(e) => setDepCarrier(e.target.value)}
                  placeholder="AI-472"
                  className={WEDDING_SLATE_INPUT_CLASS}
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                Departure Date &amp; Time ({venueTimezone})
              </span>
              <input
                type="datetime-local"
                disabled={isReadOnly}
                value={depTimeLocal}
                onChange={(e) => setDepTimeLocal(e.target.value)}
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-[10.5px] text-slate-500 dark:text-zinc-400">Destination</span>
                <input
                  type="text"
                  disabled={isReadOnly}
                  value={depDest}
                  onChange={(e) => setDepDest(e.target.value)}
                  placeholder="Delhi"
                  className={WEDDING_SLATE_INPUT_CLASS}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[10.5px] text-slate-500 dark:text-zinc-400">Airport / Gate</span>
                <input
                  type="text"
                  disabled={isReadOnly}
                  value={depGate}
                  onChange={(e) => setDepGate(e.target.value)}
                  placeholder="UDR Departure"
                  className={WEDDING_SLATE_INPUT_CLASS}
                />
              </label>
            </div>
          </div>
        </div>
      </div>

      <div className="px-4 py-3 flex items-center justify-end gap-2 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="h-9 px-3.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
        >
          Close
        </button>
        {!isReadOnly && (
          <button
            type="submit"
            disabled={saving}
            className="h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>Save Travel</span>
          </button>
        )}
      </div>
    </form>
  );
};
