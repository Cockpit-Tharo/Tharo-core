'use client';

import React from 'react';
import {
  Tag,
  Edit2,
  Trash2,
  Calendar,
  Users,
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
import { TahoeSwitch } from '@/components/shared/TahoeSwitch';
import { SalonPagedForm, SalonPagedFormBlock } from '../shared/SalonPagedForm';
import {
  SALON_MOBILE_CARD_GRID_CLASS,
  SALON_STANDARD_GRID_COLS_CLASS,
  SalonViewMode,
} from '../shared/SalonToolbarPrimitives';
import { SalonSemanticAtlas, SalonZoomCanvas } from '../shared/SalonSemanticAtlas';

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
  perUserLimit: 1,
  totalMaxUses: 0,
  active: true,
};

export function formatCouponScope(scope?: SalonCouponScope): string {
  switch (scope) {
    case 'packages':
      return 'Packages Only';
    case 'services':
      return 'Services Only';
    case 'retail':
      return 'Retail Only';
    default:
      return 'All Bills & Packages';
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
  switch (status) {
    case 'scheduled':
      return {
        label: 'Scheduled',
        cls: 'bg-sky-50 text-sky-700 border border-sky-200/80 dark:bg-white/[0.05] dark:text-zinc-300 dark:border-white/[0.1]',
      };
    case 'expired':
      return {
        label: 'Expired',
        cls: 'bg-amber-50 text-amber-700 border border-amber-200/80 dark:bg-white/[0.05] dark:text-zinc-300 dark:border-white/[0.1]',
      };
    case 'exhausted':
      return {
        label: 'Limit Reached',
        cls: 'bg-rose-50 text-rose-700 border border-rose-200/80 dark:bg-white/[0.05] dark:text-rose-300/85 dark:border-white/[0.1]',
      };
    case 'inactive':
      return {
        label: 'Paused',
        cls: 'bg-slate-100 dark:bg-white/[0.04] text-slate-500 dark:text-zinc-500 border border-slate-200/80 dark:border-white/[0.08]',
      };
    default:
      return {
        label: 'Active',
        cls: 'bg-emerald-50 text-emerald-700 border border-emerald-200/80 dark:bg-white/[0.05] dark:text-zinc-200 dark:border-white/[0.12]',
      };
  }
}

interface SalonCouponsContentProps {
  coupons: SalonCoupon[];
  paginatedCoupons: SalonCoupon[];
  viewMode: SalonViewMode;
  dynamicPageSize: number;
  highlightedId: string | null;
  canvasRef: React.RefObject<HTMLDivElement | null>;
  onPageChange: (page: number) => void;
  onViewModeChange: (mode: SalonViewMode) => void;
  onPulse: (id: string) => void;
  onEditCoupon: (coupon: SalonCoupon) => void;
  onToggleActiveCoupon: (coupon: SalonCoupon) => void;
  onDeleteCoupon: (coupon: SalonCoupon, anchorEl?: HTMLElement | null) => void;
  onFilterByScope: (scope: SalonCouponScope | 'all_scopes') => void;
}

export const SalonCouponsContent: React.FC<SalonCouponsContentProps> = ({
  coupons,
  paginatedCoupons,
  viewMode,
  dynamicPageSize,
  highlightedId,
  canvasRef,
  onPageChange,
  onViewModeChange,
  onPulse,
  onEditCoupon,
  onToggleActiveCoupon,
  onDeleteCoupon,
  onFilterByScope,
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
    <div className="space-y-3 lg:space-y-0 lg:flex-1 lg:min-h-0 lg:flex lg:flex-col lg:overflow-hidden">
      <div className={`h-fit max-h-full lg:min-h-0 flex flex-col rounded-2xl overflow-hidden ${viewMode === 'table' || coupons.length === 0 ? 'salon-tahoe-table-shell' : ''}`}>
        {viewMode === 'atlas' && coupons.length > 0 ? (
          <div
            ref={canvasRef}
            className="p-3.5 sm:p-4 lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none @container"
          >
            <SalonSemanticAtlas
              layoutId="salon-loyalty-coupons-atlas"
              domainLabel="Applies To"
              gridPageSize={dynamicPageSize}
              items={coupons.map((c, index) => ({
                id: c._id,
                index,
                title: c.code,
                subtitle: c.title || formatCouponScope(c.applicableTo),
                metric: c.type === 'percentage' ? `${c.value}%` : `₹${c.value}`,
                statusLabel: getCouponStatusBadge(c.lifecycleStatus).label,
                secondaryBadge: `${c.usedCount || 0}${c.totalMaxUses > 0 ? `/${c.totalMaxUses}` : ''} used`,
                statusTone: c.lifecycleStatus === 'active' ? 'teal' : 'neutral',
                domainGroup: formatCouponScope(c.applicableTo),
                dateValue: c.validUntil || c.validFrom || c.createdAt,
              }))}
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
            className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none @container"
          >
            <SalonZoomCanvas modeKey="loyalty-coupons-grid">
              <div className={`${SALON_STANDARD_GRID_COLS_CLASS} p-2.5 sm:p-3`}>
                {paginatedCoupons.map((c) => {
                  const badge = getCouponStatusBadge(c.lifecycleStatus);
                  const disc = renderDiscountSummary(c);
                  return (
                    <div
                      key={`coupon-grid-${c._id}`}
                      className={`p-2.5 sm:p-3 rounded-2xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5 ${
                        highlightedId === `coupon-${c._id}` ? 'salon-atlas-target-ring' : ''
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-1.5">
                          <div className="min-w-0">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-[11px] tabular-nums tracking-wide">
                              <Tag className="w-2.5 h-2.5 shrink-0" />
                              <span>{c.code}</span>
                            </span>
                            {c.title && (
                              <p className="text-[11.5px] font-semibold text-slate-800 dark:text-slate-200 mt-1 break-words leading-snug">
                                {c.title}
                              </p>
                            )}
                          </div>
                          <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold shrink-0 ${badge.cls}`}>
                            {badge.label}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-baseline justify-between gap-1.5 pt-1 border-t border-slate-200/60 dark:border-white/[0.08]">
                          <div className="min-w-0">
                            <div className="text-[14px] font-extrabold text-slate-900 dark:text-zinc-200 tabular-nums">
                              {disc.main}
                            </div>
                            {disc.sub && (
                              <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                                {disc.sub}
                              </div>
                            )}
                          </div>
                          <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300 px-1.5 py-0.5 rounded-md bg-white dark:bg-[#22242c] border border-slate-200/70 dark:border-white/[0.12] shrink-0">
                            {formatCouponScope(c.applicableTo)}
                          </span>
                        </div>

                        <div className="space-y-0.5 text-[10.5px] text-slate-500 dark:text-slate-400">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="inline-flex items-center gap-1 shrink-0">
                              <Calendar className="w-3 h-3 shrink-0" />
                              Validity
                            </span>
                            <span className="font-medium text-slate-700 dark:text-slate-300 tabular-nums text-right">
                              {formatCouponValidityRange(c.validFrom, c.validUntil)}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="inline-flex items-center gap-1 shrink-0">
                              <Users className="w-3 h-3 shrink-0" />
                              Freq & Cap
                            </span>
                            <span className="font-medium text-slate-700 dark:text-slate-300 tabular-nums text-right">
                              {formatCouponFrequency(c.perUserLimit)} · {c.usedCount || 0}
                              {c.totalMaxUses > 0 ? `/${c.totalMaxUses}` : ''} used
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1 pt-1.5 border-t border-slate-200/70 dark:border-white/[0.09]">
                        <button
                          type="button"
                          onClick={() => onToggleActiveCoupon(c)}
                          className="tahoe-touch-target relative min-h-[34px] sm:min-h-0 flex-1 min-w-[82px] py-1 px-2 rounded-lg bg-white dark:bg-[#22242c] border border-slate-200/80 dark:border-white/[0.12] text-slate-700 dark:text-slate-200 text-[10.5px] font-semibold inline-flex items-center justify-center gap-1 hover:border-teal-500/50 transition cursor-pointer"
                        >
                          {c.active ? <PauseCircle className="w-3 h-3" /> : <CheckCircle2 className="w-3 h-3" />}
                          <span>{c.active ? 'Pause' : 'Activate'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditCoupon(c)}
                          className="tahoe-touch-target relative min-h-[34px] sm:min-h-0 py-1 px-2 rounded-lg bg-white dark:bg-[#22242c] border border-slate-200/80 dark:border-white/[0.12] text-slate-700 dark:text-slate-200 text-[10.5px] font-semibold inline-flex items-center gap-1 hover:border-slate-400 transition cursor-pointer"
                        >
                          <Edit2 className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => onDeleteCoupon(c, e.currentTarget)}
                          aria-label={`Delete coupon ${c.code}`}
                          className="tahoe-touch-target relative min-h-[34px] min-w-[34px] sm:min-h-0 sm:min-w-0 p-1 rounded-lg bg-white dark:bg-[#22242c] border border-slate-200/80 dark:border-white/[0.12] text-slate-400 hover:text-rose-600 inline-flex items-center justify-center transition cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </SalonZoomCanvas>
          </div>
        ) : (
          <div ref={canvasRef} className="@container flex-1 min-h-0 flex flex-col">
            <div className="hidden md:block overflow-x-auto lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                  <tr className="border-b border-slate-100 dark:border-white/[0.08] bg-slate-50/70 dark:bg-[#181920]/70 text-slate-500 dark:text-slate-400 font-semibold text-[11px]">
                    <th className="py-2.5 px-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">Code &amp; Scope</th>
                    <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Discount</th>
                    <th className="hidden @[740px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Validity Dates</th>
                    <th className="py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Usage Limits</th>
                    <th className="hidden @[640px]:table-cell py-2.5 px-2.5 @[960px]:px-4 text-center align-middle whitespace-nowrap">Status</th>
                    <th className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">Action</th>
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
                      return (
                        <tr key={c._id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.05] transition">
                          <td className="py-2.5 px-3 @[960px]:px-4 text-left align-middle">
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
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10.5px] font-semibold ${badge.cls}`}>
                              {badge.label}
                            </span>
                          </td>

                          <td className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onToggleActiveCoupon(c)}
                                title={c.active ? 'Pause Coupon' : 'Activate Coupon'}
                                className="tahoe-touch-target relative px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-[#22242c] dark:hover:bg-white/[0.12] text-slate-700 dark:text-slate-200 font-semibold text-[11px] transition cursor-pointer"
                              >
                                {c.active ? 'Pause' : 'Activate'}
                              </button>
                              <button
                                type="button"
                                onClick={() => onEditCoupon(c)}
                                title="Edit Coupon"
                                aria-label={`Edit coupon ${c.code}`}
                                className="tahoe-touch-target relative p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.08] transition cursor-pointer"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => onDeleteCoupon(c, e.currentTarget)}
                                title="Delete Coupon"
                                aria-label={`Delete coupon ${c.code}`}
                                className="tahoe-touch-target relative p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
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

            {/* Mobile Card List */}
            {paginatedCoupons.length === 0 ? (
              <div className="md:hidden py-10 text-center text-slate-400">
                <Tag className="w-7 h-7 mx-auto mb-1.5 opacity-30" />
                <p className="font-semibold text-xs">No coupons match the selected filters</p>
              </div>
            ) : (
              <div className={`${SALON_MOBILE_CARD_GRID_CLASS} p-2`}>
                {paginatedCoupons.map((c) => {
                  const badge = getCouponStatusBadge(c.lifecycleStatus);
                  const disc = renderDiscountSummary(c);
                  return (
                    <div key={c._id} className="p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-[11px] tabular-nums">
                            <Tag className="w-2.5 h-2.5" />
                            {c.code}
                          </span>
                          <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold ${badge.cls}`}>
                            {badge.label}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-baseline justify-between gap-1.5">
                          <span className="text-[13px] font-bold text-slate-900 dark:text-zinc-200 tabular-nums">{disc.main}</span>
                          <span className="text-[10.5px] text-slate-500">{formatCouponScope(c.applicableTo)}</span>
                        </div>
                        <div className="text-[10.5px] text-slate-500 tabular-nums space-y-0.5">
                          <div>{formatCouponValidityRange(c.validFrom, c.validUntil)}</div>
                          <div>
                            {formatCouponFrequency(c.perUserLimit)} · {c.usedCount || 0}
                            {c.totalMaxUses > 0 ? `/${c.totalMaxUses}` : ''} used
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-white/[0.07]">
                        <button
                          type="button"
                          onClick={() => onToggleActiveCoupon(c)}
                          className="tahoe-touch-target relative flex-1 min-w-[82px] min-h-[36px] py-1.5 px-2.5 rounded-xl bg-slate-100 dark:bg-[#22242c] text-[11px] font-semibold cursor-pointer"
                        >
                          {c.active ? 'Pause' : 'Activate'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditCoupon(c)}
                          className="tahoe-touch-target relative min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#22242c] text-[11px] font-semibold cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={(e) => onDeleteCoupon(c, e.currentTarget)}
                          aria-label={`Delete coupon ${c.code}`}
                          className="tahoe-touch-target relative min-h-[36px] min-w-[36px] p-1.5 rounded-xl bg-slate-100 dark:bg-[#22242c] text-rose-600 inline-flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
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
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}

export const SalonCouponInspectorForm: React.FC<SalonCouponInspectorFormProps> = ({
  editingCoupon,
  couponForm,
  setCouponForm,
  submitting,
  onSubmit,
  onClose,
}) => {
  const inputCls =
    'w-full min-w-0 px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400';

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
          className="tahoe-touch-target relative p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-white/[0.08] cursor-pointer shrink-0"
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
                    <option value="all">All Bills &amp; Packages</option>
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
                    onChange={e =>
                      setCouponForm(prev => ({
                        ...prev,
                        type: e.target.value as 'percentage' | 'fixed',
                      }))
                    }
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
                    onChange={e =>
                      setCouponForm(prev => ({ ...prev, value: Number(e.target.value) || 0 }))
                    }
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
