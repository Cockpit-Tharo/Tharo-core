'use client';

import React from 'react';
import {
  Tag,
  Edit2,
  Trash2,
  CheckCircle2,
  PauseCircle,
  X,
} from 'lucide-react';
import {
  SalonCoupon,
  SalonCouponScope,
  SalonCouponLifecycleStatus,
} from '@/types/salon';
import { SalonSelect } from '../shared/SalonSelect';
import { SalonDatePicker } from '../shared/SalonDatePicker';
import {
  SALON_BENTO_STATUS_SURFACES,
  SALON_STATUS_BADGE_BASE,
  getCouponStatusMeta,
} from '../shared/SalonStatusTheme';
import { TahoeSwitch } from '@/components/shared/TahoeSwitch';
import { SalonPagedForm, SalonPagedFormBlock } from '../shared/SalonPagedForm';
import {
  SALON_MOBILE_CARD_GRID_CLASS,
  SALON_STANDARD_GRID_COLS_CLASS,
  SalonEmptyState,
  SalonSortState,
  SalonSortableHeader,
  SalonViewMode,
} from '../shared/SalonToolbarPrimitives';
import { SalonSemanticAtlas, SalonZoomCanvas } from '../shared/SalonSemanticAtlas';
import { SALON_TABLE_ACTION_GROUP_CLASS } from '../shared/SalonInspectorPrimitives';
import { SalonMobileListContainer, SalonMobileListRow } from '../shared/SalonMobileListRow';

export interface CouponFormState {
  code: string;
  title: string;
  description: string;
  type: 'percentage' | 'fixed';
  value: number;
  maxDiscountAmount: number;
  minSubtotal: number;
  applicableTo: SalonCouponScope;
  validFrom: string;
  validUntil: string;
  firstVisitOnly: boolean;
  validDaysOfWeek: number[];
  perUserLimit: number;
  totalMaxUses: number;
  active: boolean;
}

export const INITIAL_COUPON_FORM: CouponFormState = {
  code: '',
  title: '',
  description: '',
  type: 'percentage',
  value: 15,
  maxDiscountAmount: 0,
  minSubtotal: 0,
  applicableTo: 'all',
  validFrom: '',
  validUntil: '',
  firstVisitOnly: false,
  validDaysOfWeek: [],
  perUserLimit: 1,
  totalMaxUses: 0,
  active: true,
};

const COUPON_WEEKDAYS: Array<{ day: number; label: string }> = [
  { day: 0, label: 'Sun' },
  { day: 1, label: 'Mon' },
  { day: 2, label: 'Tue' },
  { day: 3, label: 'Wed' },
  { day: 4, label: 'Thu' },
  { day: 5, label: 'Fri' },
  { day: 6, label: 'Sat' },
];

export function formatCouponScope(scope?: SalonCouponScope): string {
  switch (scope) {
    case 'packages':
      return 'Packages Only';
    case 'services':
      return 'Services Only';
    case 'retail':
      return 'Retail Only';
    default:
      return 'Storewide (All Items)';
  }
}

export function formatCouponFrequency(limit?: number): string {
  const n = Math.max(0, Number(limit) || 0);
  if (n === 0) return 'Unlimited / client';
  if (n === 1) return 'Once / client';
  if (n === 2) return 'Twice / client';
  return `${n}x / client`;
}

export function formatIsoDateShort(iso?: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [y, m, d] = iso.split('-');
  return `${d}-${m}-${y}`;
}

export function formatCouponValidityRange(validFrom?: string, validUntil?: string): string {
  const f = formatIsoDateShort(validFrom);
  const u = formatIsoDateShort(validUntil);
  if (f && u) return `${f} to ${u}`;
  if (f) return `From ${f}`;
  if (u) return `Until ${u}`;
  return 'Always valid';
}

export function getCouponStatusBadge(status?: SalonCouponLifecycleStatus): {
  label: string;
  cls: string;
} {
  const meta = getCouponStatusMeta(status);
  return {
    label: meta.label,
    cls: meta.badgeClass,
  };
}

interface SalonCouponsContentProps {
  coupons: SalonCoupon[];
  totalCouponsCount: number;
  paginatedCoupons: SalonCoupon[];
  viewMode: SalonViewMode;
  dynamicPageSize: number;
  highlightedId: string | null;
  selectedCouponId?: string | null;
  canvasRef: React.RefObject<HTMLDivElement | null>;
  couponSort: SalonSortState<'code' | 'discount' | 'validity' | 'usage' | 'status'>;
  onSortCoupon: (field: 'code' | 'discount' | 'validity' | 'usage' | 'status') => void;
  onPageChange: (page: number) => void;
  onViewModeChange: (mode: SalonViewMode) => void;
  onPulse: (id: string) => void;
  onEditCoupon: (coupon: SalonCoupon) => void;
  onToggleActiveCoupon: (coupon: SalonCoupon) => void;
  onDeleteCoupon: (coupon: SalonCoupon, anchorEl?: HTMLElement | null) => void;
  onFilterByScope: (scope: SalonCouponScope | 'all_scopes') => void;
  onCreateCoupon: () => void;
  onResetFilters: () => void;
}

export const SalonCouponsContent: React.FC<SalonCouponsContentProps> = ({
  coupons,
  totalCouponsCount,
  paginatedCoupons,
  viewMode,
  dynamicPageSize,
  highlightedId,
  selectedCouponId = null,
  canvasRef,
  couponSort,
  onSortCoupon,
  onPageChange,
  onViewModeChange,
  onPulse,
  onEditCoupon,
  onToggleActiveCoupon,
  onDeleteCoupon,
  onFilterByScope,
  onCreateCoupon,
  onResetFilters,
}) => {
  const renderDiscountSummary = (c: SalonCoupon) => {
    const main =
      c.type === 'percentage'
        ? `${c.value}% Off`
        : `₹${c.value.toLocaleString('en-IN')} Off`;
    const parts: string[] = [];
    if (c.type === 'percentage' && c.maxDiscountAmount > 0) {
      parts.push(`Max ₹${c.maxDiscountAmount.toLocaleString('en-IN')}`);
    }
    if (c.minSubtotal > 0) {
      parts.push(`Min ₹${c.minSubtotal.toLocaleString('en-IN')}`);
    }
    return { main, sub: parts.join(' · ') };
  };

  return (
    <div className="space-y-3 lg:space-y-0 lg:flex-1 lg:min-h-0 lg:flex lg:flex-col lg:overflow-y-clip lg:overflow-x-visible">
      <div className={`${coupons.length > 0 ? 'lg:flex-1 lg:min-h-0' : 'h-fit max-h-full lg:min-h-0 overflow-hidden'} flex flex-col rounded-2xl`}>
        {coupons.length === 0 ? (
          <SalonEmptyState
            icon={<Tag className="w-5 h-5" />}
            title={totalCouponsCount === 0 ? 'No promo coupons created yet' : 'No matching coupons found'}
            hint={
              totalCouponsCount === 0
                ? 'Create promo codes with percentage or flat discounts, day-of-week rules, and minimum spend checks for bills and packages'
                : 'Adjust your search keywords or applicability scope filter to view matching coupons'
            }
            actionLabel={totalCouponsCount === 0 ? 'Create First Coupon' : undefined}
            onAction={totalCouponsCount === 0 ? () => onCreateCoupon() : undefined}
            secondaryLabel={totalCouponsCount > 0 ? 'Clear Filters' : undefined}
            onSecondaryAction={totalCouponsCount > 0 ? onResetFilters : undefined}
          />
        ) : viewMode === 'atlas' && coupons.length > 0 ? (
          <div
            ref={canvasRef}
            data-salon-scroll-canvas="true"
            className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none pb-2 salon-grid-shadow-canvas @container"
          >
            <SalonSemanticAtlas
              layoutId="salon-loyalty-coupons-atlas"
              domainLabel="Applies To"
              gridPageSize={dynamicPageSize}
              items={coupons.map((c, index) => {
                const badge = getCouponStatusBadge(c.lifecycleStatus);
                return {
                  id: c._id,
                  index,
                  title: c.code,
                  subtitle:
                    c.title?.trim() ||
                    (c.minSubtotal > 0
                      ? `Min bill ₹${Math.round(c.minSubtotal).toLocaleString('en-IN')}`
                      : 'Promo Coupon'),
                  metric: c.type === 'percentage' ? `${c.value}% OFF` : `₹${c.value} OFF`,
                  statusLabel: badge.label,
                  statusBadgeClass: badge.cls,
                  secondaryBadge: `${c.usedCount || 0}${c.totalMaxUses > 0 ? `/${c.totalMaxUses}` : ''} used`,
                  secondaryBadgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.slate}`,
                  statusTone: c.lifecycleStatus === 'active' ? 'teal' : 'neutral',
                  domainGroup: formatCouponScope(c.applicableTo),
                  dateValue: c.validUntil || c.validFrom || c.createdAt,
                  isSelected: Boolean(selectedCouponId && selectedCouponId === c._id),
                };
              })}
              onSelectItem={(item, targetPage) => {
                const target = coupons[item.index];
                onPageChange(targetPage);
                onViewModeChange('grid');
                onPulse(`coupon-${item.id}`);
                if (target) onEditCoupon(target);
              }}
              onFocusGroup={(groupKey) => {
                const nextScope: SalonCouponScope | 'all_scopes' =
                  groupKey === 'Packages Only'
                    ? 'packages'
                    : groupKey === 'Services Only'
                    ? 'services'
                    : groupKey === 'Retail Only'
                    ? 'retail'
                    : groupKey === 'Storewide (All Items)' || groupKey === 'All Bills & Packages'
                    ? 'all'
                    : 'all_scopes';
                onFilterByScope(nextScope);
                onViewModeChange('grid');
              }}
              onExitAtlas={() => onViewModeChange('grid')}
            />
          </div>
        ) : viewMode === 'grid' && coupons.length > 0 ? (
          <div
            ref={canvasRef}
            data-salon-scroll-canvas="true"
            className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none salon-grid-shadow-canvas @container"
          >
            <SalonZoomCanvas modeKey="loyalty-coupons-grid">
              <div className={SALON_STANDARD_GRID_COLS_CLASS}>
                {paginatedCoupons.map((c) => {
                  const badge = getCouponStatusBadge(c.lifecycleStatus);
                  const disc = renderDiscountSummary(c);
                  const isSelected = Boolean(selectedCouponId && selectedCouponId === c._id);
                  return (
                    <div
                      key={`coupon-grid-${c._id}`}
                      data-salon-selected={isSelected ? 'true' : undefined}
                      className={`h-full p-2.5 sm:p-3 rounded-2xl salon-tahoe-grid-card flex flex-col justify-between gap-2 ${
                        isSelected ? 'salon-card-selected' : ''
                      } ${highlightedId === `coupon-${c._id}` ? 'salon-atlas-target-ring' : ''}`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="pb-1.5 border-b border-slate-100 dark:border-white/[0.06] space-y-1 min-w-0">
                          <div className="flex items-center justify-between gap-2 min-w-0">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-[11px] tabular-nums tracking-wide shrink-0">
                              <Tag className="w-2.5 h-2.5 shrink-0" />
                              <span>{c.code}</span>
                            </span>
                            <span className={`${badge.cls} shrink-0`}>
                              {badge.label}
                            </span>
                          </div>
                          {c.title && (
                            <h3 className="text-xs font-bold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                              {c.title}
                            </h3>
                          )}
                        </div>

                        <div className="space-y-0.5 text-[11px] leading-snug tabular-nums min-w-0">
                          <div className="text-slate-800 dark:text-zinc-200 whitespace-normal break-words">
                            <span className="text-slate-500 dark:text-zinc-400 font-normal">Discount: </span>
                            <span className="font-semibold text-slate-900 dark:text-zinc-100">{disc.main}</span>
                            {disc.sub ? (
                              <span className="text-slate-600 dark:text-zinc-300 font-normal"> | {disc.sub}</span>
                            ) : null}
                          </div>
                          <div className="text-slate-800 dark:text-zinc-200 truncate">
                            <span className="text-slate-500 dark:text-zinc-400 font-normal">Scope: </span>
                            <span className="font-medium">{formatCouponScope(c.applicableTo)}</span>
                          </div>
                          <div className="text-slate-800 dark:text-zinc-200 truncate">
                            <span className="text-slate-500 dark:text-zinc-400 font-normal">Validity Dates: </span>
                            <span className="font-medium">{formatCouponValidityRange(c.validFrom, c.validUntil)}</span>
                          </div>
                          <div className="text-slate-800 dark:text-zinc-200 truncate">
                            <span className="text-slate-500 dark:text-zinc-400 font-normal">Usage Limits: </span>
                            <span className="font-medium">
                              {formatCouponFrequency(c.perUserLimit)} · {c.usedCount || 0}
                              {c.totalMaxUses > 0 ? `/${c.totalMaxUses}` : ''} used
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="mt-auto grid grid-cols-3 gap-2 pt-2.5 border-t border-slate-100 dark:border-white/[0.06]">
                        <button
                          type="button"
                          onClick={() => onToggleActiveCoupon(c)}
                          className="tahoe-touch-target relative h-[30px] px-1.5 rounded-lg bg-white hover:bg-slate-50 dark:bg-white/[0.05] dark:hover:bg-white/[0.1] border border-slate-200/80 dark:border-white/[0.12] text-slate-700 dark:text-zinc-200 text-[10.5px] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap transition cursor-pointer"
                        >
                          {c.active ? <PauseCircle className="w-3 h-3 shrink-0" /> : <CheckCircle2 className="w-3 h-3 shrink-0" />}
                          <span>{c.active ? 'Pause' : 'Activate'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditCoupon(c)}
                          className="tahoe-touch-target relative h-[30px] px-1.5 rounded-lg bg-white hover:bg-slate-50 dark:bg-white/[0.05] dark:hover:bg-white/[0.1] border border-slate-200/80 dark:border-white/[0.12] text-slate-700 dark:text-zinc-200 text-[10.5px] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap transition cursor-pointer"
                        >
                          <Edit2 className="w-3 h-3 shrink-0" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => onDeleteCoupon(c, e.currentTarget)}
                          aria-label={`Delete coupon ${c.code}`}
                          className="tahoe-touch-target relative h-[30px] px-1.5 rounded-lg bg-white hover:bg-rose-50 dark:bg-white/[0.05] dark:hover:bg-rose-950/35 border border-slate-200/80 dark:border-white/[0.12] text-rose-600 dark:text-rose-400 text-[10.5px] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap transition cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3 shrink-0" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </SalonZoomCanvas>
          </div>
        ) : (
          <div ref={canvasRef} data-salon-scroll-canvas="true" className="@container lg:flex-1 lg:min-h-0 flex flex-col lg:overflow-hidden">
            <div className="h-fit max-h-full lg:min-h-0 flex flex-col rounded-2xl salon-tahoe-table-shell overflow-hidden">
            <div className="hidden lg:block overflow-x-auto flex-initial min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                  <tr className="border-b border-slate-100 dark:border-white/[0.08] bg-slate-50/70 dark:bg-[#181920]/70 text-slate-500 dark:text-slate-400 font-semibold text-[11px]">
                    <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                      <SalonSortableHeader
                        label="Code & Scope"
                        direction={couponSort.field === 'code' ? couponSort.direction : null}
                        onClick={() => onSortCoupon('code')}
                      />
                    </th>
                    <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                      <SalonSortableHeader
                        label="Discount"
                        direction={couponSort.field === 'discount' ? couponSort.direction : null}
                        onClick={() => onSortCoupon('discount')}
                      />
                    </th>
                    <th className="hidden @[740px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                      <SalonSortableHeader
                        label="Validity Dates"
                        direction={couponSort.field === 'validity' ? couponSort.direction : null}
                        onClick={() => onSortCoupon('validity')}
                      />
                    </th>
                    <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                      <SalonSortableHeader
                        label="Usage Limits"
                        direction={couponSort.field === 'usage' ? couponSort.direction : null}
                        onClick={() => onSortCoupon('usage')}
                      />
                    </th>
                    <th className="hidden @[640px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                      <SalonSortableHeader
                        label="Status"
                        direction={couponSort.field === 'status' ? couponSort.direction : null}
                        onClick={() => onSortCoupon('status')}
                      />
                    </th>
                    <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                  {coupons.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400">
                        <Tag className="w-8 h-8 mx-auto mb-2 opacity-30" />
                        <p className="font-semibold text-xs">No coupons match the selected filters</p>
                        <p className="text-[11px] mt-0.5">Click New Coupon to create promo codes for bills &amp; packages</p>
                      </td>
                    </tr>
                  ) : (
                    paginatedCoupons.map((c) => {
                      const badge = getCouponStatusBadge(c.lifecycleStatus);
                      const disc = renderDiscountSummary(c);
                      const isSelected = Boolean(selectedCouponId && selectedCouponId === c._id);
                      return (
                        <tr
                          key={c._id}
                          data-salon-selected={isSelected ? 'true' : undefined}
                          className={isSelected ? 'salon-row-selected' : undefined}
                        >
                          <td className="py-2.5 px-3 text-left align-middle">
                            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-[11px] tabular-nums tracking-wide">
                              <Tag className="w-3 h-3 shrink-0" />
                              <span>{c.code}</span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 break-words leading-snug">
                              {c.title ? `${c.title} · ` : ''}
                              <span className="font-semibold text-slate-700 dark:text-slate-300">
                                {formatCouponScope(c.applicableTo)}
                              </span>
                            </div>
                          </td>

                          <td className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle tabular-nums">
                            <div className="font-extrabold text-slate-900 dark:text-zinc-200">{disc.main}</div>
                            {disc.sub && (
                              <div className="text-[10.5px] text-slate-400 mt-0.5">{disc.sub}</div>
                            )}
                            <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5 @[740px]:hidden">
                              <span className="font-semibold">Validity:</span>{' '}
                              {formatCouponValidityRange(c.validFrom, c.validUntil)}
                            </div>
                          </td>

                          <td className="hidden @[740px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle tabular-nums text-slate-600 dark:text-slate-300">
                            {formatCouponValidityRange(c.validFrom, c.validUntil)}
                          </td>

                          <td className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle tabular-nums">
                            <div className="font-semibold text-slate-800 dark:text-slate-200">
                              {formatCouponFrequency(c.perUserLimit)}
                            </div>
                            <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                              {c.usedCount || 0}
                              {c.totalMaxUses > 0 ? ` / ${c.totalMaxUses} users` : ' / Unlimited'}
                            </div>
                            <div className="text-[10.5px] text-slate-500 mt-0.5 @[640px]:hidden">
                              {badge.label}
                            </div>
                          </td>

                          <td className="hidden @[640px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle">
                            <span className={badge.cls}>
                              {badge.label}
                            </span>
                          </td>

                          <td className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                            <div className={SALON_TABLE_ACTION_GROUP_CLASS}>
                              <button
                                type="button"
                                onClick={() => onToggleActiveCoupon(c)}
                                title={c.active ? 'Pause Coupon' : 'Activate Coupon'}
                                className={`tahoe-touch-target relative h-7 px-2.5 rounded-lg bg-white/90 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/[0.12] text-slate-700 dark:text-zinc-200 font-semibold text-[11px] inline-flex items-center justify-center gap-1 whitespace-nowrap transition cursor-pointer shrink-0 ${
                                  c.active
                                    ? 'hover:bg-amber-50/85 hover:border-amber-300/85 hover:text-amber-700 dark:hover:bg-amber-500/15 dark:hover:border-amber-500/40 dark:hover:text-amber-300'
                                    : 'hover:bg-emerald-50/85 hover:border-emerald-300/85 hover:text-emerald-700 dark:hover:bg-emerald-500/15 dark:hover:border-emerald-500/40 dark:hover:text-emerald-300'
                                }`}
                              >
                                {c.active ? <PauseCircle className="w-3 h-3 shrink-0" /> : <CheckCircle2 className="w-3 h-3 shrink-0" />}
                                <span>{c.active ? 'Pause' : 'Activate'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onEditCoupon(c)}
                                title="Edit Coupon"
                                aria-label={`Edit coupon ${c.code}`}
                                className="tahoe-touch-target relative h-7 px-2.5 rounded-lg bg-white/90 hover:bg-sky-50/85 hover:border-sky-300/85 hover:text-sky-700 dark:bg-white/[0.05] dark:hover:bg-sky-500/15 dark:hover:border-sky-500/40 dark:hover:text-sky-300 border border-slate-200/85 dark:border-white/[0.12] text-slate-700 dark:text-zinc-200 font-semibold text-[11px] inline-flex items-center justify-center gap-1 whitespace-nowrap transition cursor-pointer shrink-0"
                              >
                                <Edit2 className="w-3 h-3 shrink-0" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => onDeleteCoupon(c, e.currentTarget)}
                                title="Delete Coupon"
                                aria-label={`Delete coupon ${c.code}`}
                                className="tahoe-touch-target relative h-7 px-2.5 rounded-lg bg-white/90 hover:bg-rose-50/90 hover:border-rose-300/85 dark:bg-white/[0.05] dark:hover:bg-rose-500/15 dark:hover:border-rose-500/40 border border-slate-200/85 dark:border-white/[0.12] text-rose-500 hover:text-rose-600 dark:text-rose-400 dark:hover:text-rose-300 font-semibold text-[11px] inline-flex items-center justify-center gap-1 whitespace-nowrap transition cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3 h-3 shrink-0" />
                                <span>Delete</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile List (< md) & Tablet Cards (768px-1023px) */}
            {paginatedCoupons.length === 0 ? (
              <div className="lg:hidden py-10 text-center text-slate-400">
                <Tag className="w-7 h-7 mx-auto mb-1.5 opacity-30" />
                <p className="font-semibold text-xs">No coupons match the selected filters</p>
              </div>
            ) : (
              <>
                <SalonMobileListContainer>
                  {paginatedCoupons.map((c) => {
                    const badge = getCouponStatusBadge(c.lifecycleStatus);
                    const disc = renderDiscountSummary(c);
                    const isSelected = Boolean(selectedCouponId && selectedCouponId === c._id);
                    return (
                      <SalonMobileListRow
                        key={`mob_list_coupon_${c._id}`}
                        isSelected={isSelected}
                        onClick={() => onEditCoupon(c)}
                        title={c.code}
                        titleBadge={
                          c.title ? (
                            <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 truncate max-w-[130px]">
                              {c.title}
                            </span>
                          ) : undefined
                        }
                        subtitle={`${disc.main} · ${formatCouponScope(c.applicableTo)} · ${c.usedCount || 0}${c.totalMaxUses > 0 ? `/${c.totalMaxUses}` : ''} used`}
                        statusPill={<span className={badge.cls}>{badge.label}</span>}
                        actions={[
                          {
                            id: 'toggle',
                            label: c.active ? 'Pause Coupon' : 'Activate Coupon',
                            icon: c.active ? <PauseCircle className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />,
                            onClick: () => onToggleActiveCoupon(c),
                          },
                          {
                            id: 'edit',
                            label: 'Edit Coupon',
                            icon: <Edit2 className="w-3.5 h-3.5" />,
                            onClick: () => onEditCoupon(c),
                          },
                          {
                            id: 'delete',
                            label: 'Delete Coupon',
                            icon: <Trash2 className="w-3.5 h-3.5" />,
                            tone: 'danger',
                            onClick: () => onDeleteCoupon(c, document.body),
                          },
                        ]}
                      />
                    );
                  })}
                </SalonMobileListContainer>
                <div className={`hidden md:grid ${SALON_MOBILE_CARD_GRID_CLASS} p-2`}>
                {paginatedCoupons.map((c) => {
                  const badge = getCouponStatusBadge(c.lifecycleStatus);
                  const disc = renderDiscountSummary(c);
                  const isSelected = Boolean(selectedCouponId && selectedCouponId === c._id);
                  return (
                    <div
                      key={c._id}
                      data-salon-selected={isSelected ? 'true' : undefined}
                      className={`p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-2 ${
                        isSelected ? 'salon-card-selected' : ''
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="pb-1.5 border-b border-slate-100 dark:border-white/[0.06] space-y-1 min-w-0">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-[11px] tabular-nums shrink-0">
                              <Tag className="w-2.5 h-2.5 shrink-0" />
                              <span>{c.code}</span>
                            </span>
                            <span className={`${badge.cls} shrink-0`}>
                              {badge.label}
                            </span>
                          </div>
                          {c.title && (
                            <p className="text-xs font-bold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                              {c.title}
                            </p>
                          )}
                        </div>
                        <div className="space-y-0.5 text-[11px] leading-snug tabular-nums min-w-0">
                          <div className="text-slate-800 dark:text-zinc-200 whitespace-normal break-words">
                            <span className="text-slate-500 dark:text-zinc-400">Discount: </span>
                            <span className="font-semibold">{disc.main}</span>
                            {disc.sub ? <span className="text-slate-600 dark:text-zinc-300"> | {disc.sub}</span> : null}
                          </div>
                          <div className="text-slate-800 dark:text-zinc-200 truncate">
                            <span className="text-slate-500 dark:text-zinc-400">Scope: </span>
                            <span className="font-medium">{formatCouponScope(c.applicableTo)}</span>
                          </div>
                          <div className="text-slate-800 dark:text-zinc-200 truncate">
                            <span className="text-slate-500 dark:text-zinc-400">Validity Dates: </span>
                            <span className="font-medium">{formatCouponValidityRange(c.validFrom, c.validUntil)}</span>
                          </div>
                          <div className="text-slate-800 dark:text-zinc-200 truncate">
                            <span className="text-slate-500 dark:text-zinc-400">Usage Limits: </span>
                            <span className="font-medium">
                              {formatCouponFrequency(c.perUserLimit)} · {c.usedCount || 0}
                              {c.totalMaxUses > 0 ? `/${c.totalMaxUses}` : ''} used
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-white/[0.07]">
                        <button
                          type="button"
                          onClick={() => onToggleActiveCoupon(c)}
                          className="tahoe-touch-target relative min-h-[40px] lg:min-h-[34px] px-2 rounded-lg bg-white dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.12] text-slate-700 dark:text-zinc-200 text-[11px] font-semibold inline-flex items-center justify-center cursor-pointer"
                        >
                          {c.active ? 'Pause' : 'Activate'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditCoupon(c)}
                          className="tahoe-touch-target relative min-h-[40px] lg:min-h-[34px] px-2 rounded-lg bg-white dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.12] text-slate-700 dark:text-zinc-200 text-[11px] font-semibold inline-flex items-center justify-center cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={(e) => onDeleteCoupon(c, e.currentTarget)}
                          aria-label={`Delete coupon ${c.code}`}
                          className="tahoe-touch-target relative min-h-[40px] lg:min-h-[34px] px-2 rounded-lg bg-white dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.12] text-rose-600 dark:text-rose-400 text-[11px] font-semibold inline-flex items-center justify-center cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
              </>
            )}
          </div>
          </div>
        )}
      </div>
    </div>
  );
};

interface SalonCouponInspectorFormProps {
  editingCoupon: SalonCoupon | null;
  couponForm: CouponFormState;
  setCouponForm: React.Dispatch<React.SetStateAction<CouponFormState>>;
  submitting: boolean;
  formError?: string | null;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}

export const SalonCouponInspectorForm: React.FC<SalonCouponInspectorFormProps> = ({
  editingCoupon,
  couponForm,
  setCouponForm,
  submitting,
  formError,
  onSubmit,
  onClose,
}) => {
  const inputCls =
    'w-full min-w-0 min-h-[42px] lg:min-h-0 px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-base lg:text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400';

  const freqPresetValue = [0, 1, 2, 3, 5].includes(couponForm.perUserLimit)
    ? String(couponForm.perUserLimit)
    : 'custom';

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      <div className="px-4 py-3.5 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Tag className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
          <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">
            {editingCoupon ? `Edit Coupon ${editingCoupon.code}` : 'Create Promo Coupon'}
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close coupon inspector"
          className="tahoe-touch-target relative w-9 h-9 lg:w-8 lg:h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-white/[0.08] cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <SalonPagedForm
        resetKey={`coupon-${editingCoupon?._id || 'new'}`}
        onSubmit={onSubmit}
        onCancel={onClose}
        submitLabel={editingCoupon ? 'Save Coupon' : 'Create Coupon'}
        submittingLabel="Saving"
        isSubmitting={submitting}
        topBanner={
          formError ? (
            <div className="rounded-xl bg-amber-50/95 dark:bg-amber-950/60 border border-amber-200/90 dark:border-amber-800/60 px-3 py-2 text-[11px] font-medium text-amber-950 dark:text-amber-100">
              {formError}
            </div>
          ) : undefined
        }
        footerClassName="!bg-transparent !border-t-0"
        blocks={[
          {
            id: 'coupon-code-status',
            content: (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="min-w-0">
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Coupon Code *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    placeholder="PKG15"
                    value={couponForm.code}
                    onChange={e =>
                      setCouponForm(prev => ({
                        ...prev,
                        code: e.target.value.toUpperCase().replace(/\s+/g, ''),
                      }))
                    }
                    className={`${inputCls} font-bold tracking-wide uppercase tabular-nums`}
                  />
                </div>
                <div className="min-w-0">
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Coupon Status
                  </label>
                  <div
                    onClick={() => setCouponForm(prev => ({ ...prev, active: !prev.active }))}
                    className={`${inputCls} min-h-[44px] sm:min-h-0 flex items-center justify-between gap-2 cursor-pointer select-none font-semibold`}
                  >
                    <span>{couponForm.active ? 'Active' : 'Paused'}</span>
                    <TahoeSwitch
                      checked={couponForm.active}
                      onChange={(next) => setCouponForm(prev => ({ ...prev, active: next }))}
                      label="Coupon active status"
                      size="mini"
                    />
                  </div>
                </div>
              </div>
            ),
          },
          {
            id: 'coupon-title-scope',
            content: (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Campaign Title
                  </label>
                  <input
                    type="text"
                    placeholder="Package Festive Offer"
                    value={couponForm.title}
                    onChange={e => setCouponForm(prev => ({ ...prev, title: e.target.value }))}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Applies To *
                  </label>
                  <SalonSelect
                    value={couponForm.applicableTo}
                    onChange={e =>
                      setCouponForm(prev => ({
                        ...prev,
                        applicableTo: e.target.value as SalonCouponScope,
                      }))
                    }
                    className={`${inputCls} cursor-pointer font-semibold`}
                  >
                    <option value="all">Storewide (All Items)</option>
                    <option value="packages">Packages Only</option>
                    <option value="services">Services Only</option>
                    <option value="retail">Retail Products Only</option>
                  </SalonSelect>
                </div>
              </div>
            ),
          },
          {
            id: 'coupon-discount-values',
            content: (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Discount Type *
                  </label>
                  <SalonSelect
                    value={couponForm.type}
                    onChange={e => {
                      const nextType = e.target.value as 'percentage' | 'fixed';
                      setCouponForm(prev => ({
                        ...prev,
                        type: nextType,
                        value:
                          nextType === 'percentage'
                            ? Math.min(100, Math.max(0, prev.value))
                            : Math.max(0, prev.value),
                      }));
                    }}
                    className={`${inputCls} cursor-pointer font-semibold`}
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="fixed">Fixed Amount (₹)</option>
                  </SalonSelect>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {couponForm.type === 'percentage' ? 'Discount % *' : 'Discount ₹ *'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={couponForm.type === 'percentage' ? 100 : undefined}
                    required
                    value={couponForm.value}
                    onChange={e => {
                      const raw = Number(e.target.value) || 0;
                      const clamped =
                        couponForm.type === 'percentage'
                          ? Math.min(100, Math.max(0, raw))
                          : Math.max(0, raw);
                      setCouponForm(prev => ({ ...prev, value: clamped }));
                    }}
                    className={`${inputCls} font-bold tabular-nums`}
                  />
                </div>
              </div>
            ),
          },
          {
            id: 'coupon-caps',
            content: (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Min Bill / Package (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={couponForm.minSubtotal}
                    onChange={e =>
                      setCouponForm(prev => ({
                        ...prev,
                        minSubtotal: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className={`${inputCls} tabular-nums`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Max Discount Cap (₹, 0 = none)
                  </label>
                  <input
                    type="number"
                    min={0}
                    disabled={couponForm.type === 'fixed'}
                    value={couponForm.type === 'fixed' ? 0 : couponForm.maxDiscountAmount}
                    onChange={e =>
                      setCouponForm(prev => ({
                        ...prev,
                        maxDiscountAmount: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className={`${inputCls} tabular-nums disabled:opacity-50`}
                  />
                </div>
              </div>
            ),
          },
          {
            id: 'coupon-frequency-cap',
            content: (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Usable Per Client
                  </label>
                  <SalonSelect
                    value={freqPresetValue}
                    onChange={e => {
                      const val = e.target.value;
                      if (val === 'custom') {
                        setCouponForm(prev => ({
                          ...prev,
                          perUserLimit: prev.perUserLimit > 0 ? prev.perUserLimit : 4,
                        }));
                      } else {
                        setCouponForm(prev => ({ ...prev, perUserLimit: Number(val) }));
                      }
                    }}
                    className={`${inputCls} cursor-pointer font-semibold`}
                  >
                    <option value="1">Once per client (1x)</option>
                    <option value="2">Twice per client (2x)</option>
                    <option value="3">3 times per client</option>
                    <option value="5">5 times per client</option>
                    <option value="0">Unlimited per client</option>
                    <option value="custom">Custom count</option>
                  </SalonSelect>
                  {freqPresetValue === 'custom' && (
                    <input
                      type="number"
                      min={1}
                      value={couponForm.perUserLimit}
                      onChange={e =>
                        setCouponForm(prev => ({
                          ...prev,
                          perUserLimit: Math.max(1, Math.round(Number(e.target.value) || 1)),
                        }))
                      }
                      className={`${inputCls} mt-1.5 tabular-nums`}
                      placeholder="Uses per client"
                    />
                  )}
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Total Max Users / Uses (0 = unlimited)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={couponForm.totalMaxUses}
                    onChange={e =>
                      setCouponForm(prev => ({
                        ...prev,
                        totalMaxUses: Math.max(0, Math.round(Number(e.target.value) || 0)),
                      }))
                    }
                    className={`${inputCls} tabular-nums`}
                  />
                </div>
              </div>
            ),
          },
          {
            id: 'coupon-validity-dates',
            content: (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      Valid From Date
                    </label>
                    {couponForm.validFrom && (
                      <button
                        type="button"
                        onClick={() => setCouponForm(prev => ({ ...prev, validFrom: '' }))}
                        className="tahoe-touch-target relative text-[10.5px] font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <SalonDatePicker
                    value={couponForm.validFrom}
                    onChange={e => setCouponForm(prev => ({ ...prev, validFrom: e.target.value }))}
                    placeholder="Starts immediately"
                    className={`${inputCls} cursor-pointer tabular-nums`}
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      Valid Until Date
                    </label>
                    {couponForm.validUntil && (
                      <button
                        type="button"
                        onClick={() => setCouponForm(prev => ({ ...prev, validUntil: '' }))}
                        className="tahoe-touch-target relative text-[10.5px] font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <SalonDatePicker
                    value={couponForm.validUntil}
                    onChange={e => setCouponForm(prev => ({ ...prev, validUntil: e.target.value }))}
                    min={couponForm.validFrom || undefined}
                    placeholder="No expiry"
                    align="right"
                    className={`${inputCls} cursor-pointer tabular-nums`}
                  />
                </div>
              </div>
            ),
          },
          {
            id: 'coupon-eligibility-days',
            content: (
              <div className="space-y-2.5">
                <div
                  onClick={() =>
                    setCouponForm(prev => ({ ...prev, firstVisitOnly: !prev.firstVisitOnly }))
                  }
                  className={`${inputCls} min-h-[44px] sm:min-h-0 flex items-center justify-between gap-2 cursor-pointer select-none`}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-slate-800 dark:text-zinc-100">
                      First-Visit Only
                    </div>
                    <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                      Restrict redemption to new walk-in or zero-visit clients
                    </div>
                  </div>
                  <TahoeSwitch
                    checked={couponForm.firstVisitOnly}
                    onChange={(next) =>
                      setCouponForm(prev => ({ ...prev, firstVisitOnly: next }))
                    }
                    label="Toggle first-visit only restriction"
                    size="mini"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      Day-of-Week (Happy Hour)
                    </label>
                    <span className="text-[10.5px] font-medium text-slate-500 dark:text-zinc-400">
                      {couponForm.validDaysOfWeek.length === 0
                        ? 'All Days'
                        : `${couponForm.validDaysOfWeek.length} day${couponForm.validDaysOfWeek.length === 1 ? '' : 's'} selected`}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {COUPON_WEEKDAYS.map(({ day, label }) => {
                      const active = couponForm.validDaysOfWeek.includes(day);
                      return (
                        <button
                          key={day}
                          type="button"
                          onClick={() =>
                            setCouponForm(prev => {
                              const exists = prev.validDaysOfWeek.includes(day);
                              const nextDays = exists
                                ? prev.validDaysOfWeek.filter((d) => d !== day)
                                : [...prev.validDaysOfWeek, day].sort((a, b) => a - b);
                              return { ...prev, validDaysOfWeek: nextDays };
                            })
                          }
                          className={`tahoe-touch-target min-h-[34px] sm:min-h-[28px] px-2.5 rounded-xl text-[11px] font-semibold border transition cursor-pointer ${
                            active
                              ? 'bg-[#0f766e] text-white border-[#0f766e] dark:bg-teal-600 dark:border-teal-500'
                              : 'bg-white/82 dark:bg-white/[0.06] text-slate-600 dark:text-zinc-300 border-slate-200/85 dark:border-white/10 hover:bg-white dark:hover:bg-white/[0.12]'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ),
          },
          {
            id: 'coupon-notes',
            content: (
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Offer Notes / Terms (Optional)
                </label>
                <input
                  type="text"
                  placeholder="Valid on Bridal and Spa package passes"
                  value={couponForm.description}
                  onChange={e => setCouponForm(prev => ({ ...prev, description: e.target.value }))}
                  className={inputCls}
                />
              </div>
            ),
          },
        ] satisfies SalonPagedFormBlock[]}
      />
    </div>
  );
};
