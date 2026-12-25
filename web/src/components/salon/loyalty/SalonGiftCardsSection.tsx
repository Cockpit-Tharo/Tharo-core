'use client';

import React, { useState } from 'react';
import {
  Ban,
  Check,
  Copy,
  CreditCard,
  Eye,
  X,
} from 'lucide-react';
import { SalonMobileListContainer, SalonMobileListRow } from '../shared/SalonMobileListRow';
import { RoleGuard } from '@/components/auth/RoleGuard';
import { SalonGiftCard, SalonGiftCardStatus } from '@/types/salon';
import { SalonDatePicker } from '../shared/SalonDatePicker';
import { SalonPagedForm, SalonPagedFormBlock } from '../shared/SalonPagedForm';
import { SalonQrSvg } from '../shared/SalonQrSvg';
import {
  SALON_BENTO_STATUS_SURFACES,
  SALON_STATUS_BADGE_BASE,
} from '../shared/SalonStatusTheme';
import {
  SALON_MOBILE_CARD_GRID_CLASS,
  SALON_STANDARD_GRID_COLS_CLASS,
  SalonEmptyState,
  SalonSortState,
  SalonSortableHeader,
  SalonViewMode,
} from '../shared/SalonToolbarPrimitives';
import {
  SALON_TABLE_ACTION_GROUP_CLASS,
  SalonInspectorKvRow,
  SalonInspectorOverviewCard,
  SalonViewActionButton,
} from '../shared/SalonInspectorPrimitives';
import { SalonSemanticAtlas, SalonZoomCanvas } from '../shared/SalonSemanticAtlas';

export type GiftCardPaymentMethod = 'upi' | 'cash' | 'card' | 'complimentary';

export interface GiftCardFormState {
  code: string;
  initialBalance: string;
  validityDays: string;
  expiresAt: string;
  paymentMethod: GiftCardPaymentMethod;
  purchaserName: string;
  recipientName: string;
  recipientPhone: string;
  notes: string;
}

export const INITIAL_GIFT_CARD_FORM: GiftCardFormState = {
  code: '',
  initialBalance: '2000',
  validityDays: '365',
  expiresAt: '',
  paymentMethod: 'upi',
  purchaserName: '',
  recipientName: '',
  recipientPhone: '',
  notes: '',
};

export function resolveEffectiveGiftCardStatus(
  card: SalonGiftCard,
  nowMs?: number
): SalonGiftCardStatus {
  if (card.effectiveStatus) return card.effectiveStatus;
  if (
    card.status === 'active' &&
    card.expiresAt &&
    typeof nowMs === 'number' &&
    new Date(card.expiresAt).getTime() <= nowMs
  ) {
    return 'expired';
  }
  return card.status || 'active';
}

export function getGiftCardStatusBadge(status: SalonGiftCardStatus): {
  label: string;
  cls: string;
} {
  switch (status) {
    case 'active':
      return {
        label: 'Active',
        cls: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.mint}`,
      };
    case 'redeemed':
      return {
        label: 'Redeemed',
        cls: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.slate}`,
      };
    case 'expired':
      return {
        label: 'Expired',
        cls: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.pastelYellow}`,
      };
    case 'void':
    default:
      return {
        label: 'Void',
        cls: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.cancelled}`,
      };
  }
}

function formatCardDate(iso?: string | null): string {
  if (!iso) return 'No expiry';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return 'No expiry';
  return dt.toLocaleDateString('en-GB');
}

interface SalonGiftCardsContentProps {
  giftCards: SalonGiftCard[];
  totalGiftCardsCount: number;
  paginatedGiftCards: SalonGiftCard[];
  viewMode: SalonViewMode;
  dynamicPageSize: number;
  highlightedId: string | null;
  selectedGiftCardId?: string | null;
  nowRefMs?: number;
  canvasRef: React.RefObject<HTMLDivElement | null>;
  giftCardSort: SalonSortState<'code' | 'balance' | 'expiry' | 'status'>;
  onSortGiftCard: (field: 'code' | 'balance' | 'expiry' | 'status') => void;
  onPageChange: (page: number) => void;
  onViewModeChange: (mode: SalonViewMode) => void;
  onPulse: (key: string) => void;
  onInspectCard: (card: SalonGiftCard) => void;
  onVoidCard: (card: SalonGiftCard, anchorEl: HTMLElement | null) => void;
  onFilterByStatus: (status: 'all' | SalonGiftCardStatus) => void;
  onIssueGiftCard: () => void;
  onResetFilters: () => void;
}

export const SalonGiftCardsContent: React.FC<SalonGiftCardsContentProps> = ({
  giftCards,
  totalGiftCardsCount,
  paginatedGiftCards,
  viewMode,
  dynamicPageSize,
  highlightedId,
  selectedGiftCardId,
  nowRefMs,
  canvasRef,
  giftCardSort,
  onSortGiftCard,
  onPageChange,
  onViewModeChange,
  onPulse,
  onInspectCard,
  onVoidCard,
  onFilterByStatus,
  onIssueGiftCard,
  onResetFilters,
}) => {
  return (
    <div className="space-y-3 lg:space-y-0 lg:flex-1 lg:min-h-0 lg:flex lg:flex-col lg:overflow-y-clip lg:overflow-x-visible">
      <div
        className={`${
          giftCards.length > 0
            ? 'lg:flex-1 lg:min-h-0'
            : 'h-fit max-h-full lg:min-h-0 overflow-hidden'
        } flex flex-col rounded-2xl`}
      >
        {giftCards.length === 0 ? (
          <SalonEmptyState
            icon={<CreditCard className="w-5 h-5" />}
            title={totalGiftCardsCount === 0 ? 'No gift cards issued yet' : 'No matching gift cards found'}
            hint={
              totalGiftCardsCount === 0
                ? 'Issue digital or physical gift cards with custom codes, expiry dates, and instant POS balance redemption'
                : 'Adjust your search keywords or gift card status filter to view matching vouchers'
            }
            actionLabel={totalGiftCardsCount === 0 ? 'Issue First Gift Card' : undefined}
            onAction={totalGiftCardsCount === 0 ? () => onIssueGiftCard() : undefined}
            secondaryLabel={totalGiftCardsCount > 0 ? 'Clear Filters' : undefined}
            onSecondaryAction={totalGiftCardsCount > 0 ? onResetFilters : undefined}
          />
        ) : viewMode === 'atlas' && giftCards.length > 0 ? (
          <div
            ref={canvasRef}
            data-salon-scroll-canvas="true"
            className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none pb-2 salon-grid-shadow-canvas @container"
          >
            <SalonSemanticAtlas
              layoutId="salon-loyalty-gift-cards-atlas"
              domainLabel="Status"
              gridPageSize={dynamicPageSize}
              items={giftCards.map((card, index) => {
                const eff = resolveEffectiveGiftCardStatus(card, nowRefMs);
                const badge = getGiftCardStatusBadge(eff);
                return {
                  id: card._id,
                  index,
                  title: card.code,
                  subtitle:
                    card.recipientName || card.purchaserName || card.recipientPhone || 'Open bearer card',
                  metric: `₹${Math.round(card.remainingBalance || 0).toLocaleString('en-IN')}`,
                  statusLabel: badge.label,
                  statusBadgeClass: badge.cls,
                  secondaryBadge: `Of ₹${Math.round(card.initialBalance || 0).toLocaleString('en-IN')}`,
                  secondaryBadgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.slate}`,
                  statusTone: eff === 'active' ? 'teal' : eff === 'expired' ? 'amber' : 'neutral',
                  domainGroup: eff,
                  dateValue: card.expiresAt || card.createdAt,
                  isSelected: selectedGiftCardId === card._id,
                };
              })}
              onSelectItem={(item, targetPage) => {
                const target = giftCards[item.index];
                onPageChange(targetPage);
                onViewModeChange('grid');
                onPulse(`giftcard-${item.id}`);
                if (target) onInspectCard(target);
              }}
              onFocusGroup={(groupKey) => {
                onFilterByStatus((groupKey as SalonGiftCardStatus) || 'all');
                onViewModeChange('grid');
              }}
              onExitAtlas={() => onViewModeChange('grid')}
            />
          </div>
        ) : viewMode === 'grid' && giftCards.length > 0 ? (
          <div
            ref={canvasRef}
            data-salon-scroll-canvas="true"
            className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none salon-grid-shadow-canvas @container"
          >
            <SalonZoomCanvas modeKey="loyalty-gift-cards-grid">
              <div className={SALON_STANDARD_GRID_COLS_CLASS}>
                {paginatedGiftCards.map((card) => {
                  const eff = resolveEffectiveGiftCardStatus(card, nowRefMs);
                  const badge = getGiftCardStatusBadge(eff);
                  const isSelected = selectedGiftCardId === card._id;
                  return (
                    <div
                      key={`grid_gc_${card._id}`}
                      data-salon-selected={isSelected ? 'true' : undefined}
                      onClick={() => onInspectCard(card)}
                      className={`@container h-full p-2.5 sm:p-3 rounded-2xl salon-tahoe-grid-card flex flex-col justify-between gap-2 cursor-pointer ${
                        isSelected ? 'salon-card-selected' : ''
                      } ${highlightedId === `giftcard-${card._id}` ? 'salon-atlas-target-ring' : ''}`}
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-start justify-between gap-2 pb-1.5 border-b border-slate-100 dark:border-white/[0.06]">
                          <div className="min-w-0">
                            <div className="font-mono font-bold text-xs text-slate-900 dark:text-white tracking-tight truncate">
                              {card.code}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                              {card.recipientName || card.purchaserName || 'Bearer Gift Card'}
                            </div>
                          </div>
                          <span className={`${badge.cls} shrink-0`}>{badge.label}</span>
                        </div>
                        <div className="space-y-0.5 text-[11.5px] tabular-nums">
                          <div className="text-slate-600 dark:text-zinc-400">
                            Remaining:{' '}
                            <span className="font-bold text-slate-900 dark:text-white">
                              ₹{Math.round(card.remainingBalance || 0).toLocaleString('en-IN')}
                            </span>{' '}
                            <span className="text-slate-400">
                              / ₹{Math.round(card.initialBalance || 0).toLocaleString('en-IN')}
                            </span>
                          </div>
                          <div className="text-slate-600 dark:text-zinc-400">
                            Expires:{' '}
                            <span className="font-medium text-slate-800 dark:text-zinc-200">
                              {formatCardDate(card.expiresAt)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div
                        className="mt-auto pt-2 border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-between gap-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => onInspectCard(card)}
                          className="flex-1 h-[30px] px-2 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-white/[0.06] dark:hover:bg-white/[0.11] border border-slate-200/85 dark:border-white/10 text-slate-700 dark:text-zinc-200 text-[11px] font-semibold cursor-pointer"
                        >
                          View &amp; QR
                        </button>
                        {eff === 'active' && (
                          <RoleGuard allowed={['SUPER_ADMIN', 'TENANT_ADMIN', 'OWNER', 'MANAGER']}>
                            <button
                              type="button"
                              onClick={(e) => onVoidCard(card, e.currentTarget)}
                              className="h-[30px] px-2.5 rounded-lg bg-rose-50/85 hover:bg-rose-100 dark:bg-rose-500/12 dark:hover:bg-rose-500/20 border border-rose-200/75 dark:border-rose-500/25 text-rose-600 dark:text-rose-400 text-[11px] font-semibold cursor-pointer"
                            >
                              Void
                            </button>
                          </RoleGuard>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </SalonZoomCanvas>
          </div>
        ) : (
          <div className="h-fit max-h-full lg:min-h-0 flex flex-col salon-tahoe-table-shell overflow-hidden rounded-2xl">
            <div ref={canvasRef} data-salon-scroll-canvas="true" className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
              {/* Desktop Table */}
              <div className="hidden lg:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                    <tr className="bg-slate-50/70 dark:bg-[#181920]/70 border-b border-slate-200/80 dark:border-white/[0.08] text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                      <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                        <SalonSortableHeader
                          label="Gift Card Code"
                          direction={giftCardSort.field === 'code' ? giftCardSort.direction : null}
                          onClick={() => onSortGiftCard('code')}
                        />
                      </th>
                      <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                        Recipient &amp; Purchaser
                      </th>
                      <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                        <SalonSortableHeader
                          label="Remaining Balance"
                          direction={giftCardSort.field === 'balance' ? giftCardSort.direction : null}
                          onClick={() => onSortGiftCard('balance')}
                        />
                      </th>
                      <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                        <SalonSortableHeader
                          label="Expires"
                          direction={giftCardSort.field === 'expiry' ? giftCardSort.direction : null}
                          onClick={() => onSortGiftCard('expiry')}
                        />
                      </th>
                      <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                        <SalonSortableHeader
                          label="Status"
                          direction={giftCardSort.field === 'status' ? giftCardSort.direction : null}
                          onClick={() => onSortGiftCard('status')}
                        />
                      </th>
                      <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                    {paginatedGiftCards.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-12 text-center text-slate-400">
                          <CreditCard className="w-7 h-7 mx-auto mb-1.5 opacity-30" />
                          <p className="font-semibold text-xs">No gift cards issued yet</p>
                        </td>
                      </tr>
                    ) : (
                      paginatedGiftCards.map((card) => {
                        const eff = resolveEffectiveGiftCardStatus(card, nowRefMs);
                        const badge = getGiftCardStatusBadge(eff);
                        const isSelected = selectedGiftCardId === card._id;
                        return (
                          <tr
                            key={card._id}
                            data-salon-selected={isSelected ? 'true' : undefined}
                            onClick={() => onInspectCard(card)}
                            className={`cursor-pointer ${isSelected ? 'salon-row-selected' : ''}`}
                          >
                            <td className="py-2.5 px-3 text-left align-middle">
                              <div className="font-mono font-bold text-[12.5px] text-slate-900 dark:text-white">
                                {card.code}
                              </div>
                              <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                                Issued {formatCardDate(card.createdAt)} · {card.redemptions?.length || 0} redemptions
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-center align-middle text-slate-700 dark:text-zinc-200">
                              <div className="font-medium whitespace-normal break-words">
                                {card.recipientName || card.purchaserName || 'Bearer Card'}
                              </div>
                              {card.recipientPhone && (
                                <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
                                  {card.recipientPhone}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-center align-middle tabular-nums">
                              <div className="font-bold text-slate-900 dark:text-white">
                                ₹{Math.round(card.remainingBalance || 0).toLocaleString('en-IN')}
                              </div>
                              <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                                of ₹{Math.round(card.initialBalance || 0).toLocaleString('en-IN')}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-center align-middle tabular-nums text-slate-700 dark:text-zinc-300">
                              {formatCardDate(card.expiresAt)}
                            </td>
                            <td className="py-2.5 px-3 text-center align-middle">
                              <span className={badge.cls}>{badge.label}</span>
                            </td>
                            <td
                              className="py-2.5 px-3 text-center align-middle whitespace-nowrap"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className={SALON_TABLE_ACTION_GROUP_CLASS}>
                                <SalonViewActionButton
                                  variant="boxed"
                                  isSelected={isSelected}
                                  onClick={() => onInspectCard(card)}
                                  label={`Inspect gift card ${card.code}`}
                                />
                                {eff === 'active' && (
                                  <RoleGuard allowed={['SUPER_ADMIN', 'TENANT_ADMIN', 'OWNER', 'MANAGER']}>
                                    <button
                                      type="button"
                                      onClick={(e) => onVoidCard(card, e.currentTarget)}
                                      data-tahoe-tooltip="Void Gift Card"
                                      aria-label={`Void gift card ${card.code}`}
                                      className="tahoe-touch-target relative h-7 px-2 rounded-lg border border-rose-200/75 dark:border-rose-500/30 bg-white/90 dark:bg-white/[0.05] hover:bg-rose-50 dark:hover:bg-rose-500/15 text-rose-600 dark:text-rose-400 text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer shrink-0"
                                    >
                                      <Ban className="w-3 h-3 shrink-0" />
                                      <span>Void</span>
                                    </button>
                                  </RoleGuard>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Mobile List (< md) & Tablet Card Grid (768px-1023px) */}
              {paginatedGiftCards.length === 0 ? (
                <div className="lg:hidden py-10 text-center text-slate-400">
                  <CreditCard className="w-7 h-7 mx-auto mb-1.5 opacity-30" />
                  <p className="font-semibold text-xs">No gift cards issued yet</p>
                </div>
              ) : (
                <>
                  <SalonMobileListContainer>
                    {paginatedGiftCards.map((card) => {
                      const eff = resolveEffectiveGiftCardStatus(card, nowRefMs);
                      const badge = getGiftCardStatusBadge(eff);
                      return (
                        <SalonMobileListRow
                          key={`mob_list_gc_${card._id}`}
                          onClick={() => onInspectCard(card)}
                          title={card.code}
                          subtitle={`${card.recipientName || card.purchaserName || 'Bearer Gift Card'} · Exp ${formatCardDate(card.expiresAt)}`}
                          trailingMetric={`₹${Math.round(card.remainingBalance || 0).toLocaleString('en-IN')}`}
                          statusPill={<span className={badge.cls}>{badge.label}</span>}
                          actions={[
                            {
                              id: 'inspect',
                              label: 'Inspect Card',
                              icon: <Eye className="w-3.5 h-3.5" />,
                              onClick: () => onInspectCard(card),
                            },
                            ...(eff === 'active'
                              ? [
                                  {
                                    id: 'void',
                                    label: 'Void Card',
                                    icon: <Ban className="w-3.5 h-3.5" />,
                                    tone: 'danger' as const,
                                    onClick: () => onVoidCard(card, document.body),
                                  },
                                ]
                              : []),
                          ]}
                        />
                      );
                    })}
                  </SalonMobileListContainer>
                  <div className={`hidden md:grid ${SALON_MOBILE_CARD_GRID_CLASS} p-2`}>
                  {paginatedGiftCards.map((card) => {
                    const eff = resolveEffectiveGiftCardStatus(card, nowRefMs);
                    const badge = getGiftCardStatusBadge(eff);
                    return (
                      <div
                        key={`mob_gc_${card._id}`}
                        onClick={() => onInspectCard(card)}
                        className="p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-2 cursor-pointer"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-mono font-bold text-xs text-slate-900 dark:text-white truncate">
                              {card.code}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                              {card.recipientName || card.purchaserName || 'Bearer Gift Card'}
                            </div>
                          </div>
                          <span className={`${badge.cls} shrink-0`}>{badge.label}</span>
                        </div>
                        <div className="flex items-center justify-between text-xs tabular-nums pt-1 border-t border-slate-100 dark:border-white/[0.07]">
                          <span className="font-bold text-slate-900 dark:text-white">
                            ₹{Math.round(card.remainingBalance || 0).toLocaleString('en-IN')}{' '}
                            <span className="font-normal text-slate-400">
                              / ₹{Math.round(card.initialBalance || 0).toLocaleString('en-IN')}
                            </span>
                          </span>
                          <span className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                            Exp {formatCardDate(card.expiresAt)}
                          </span>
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

interface SalonGiftCardIssueFormProps {
  form: GiftCardFormState;
  setForm: React.Dispatch<React.SetStateAction<GiftCardFormState>>;
  submitting: boolean;
  formError: string | null;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}

export const SalonGiftCardIssueForm: React.FC<SalonGiftCardIssueFormProps> = ({
  form,
  setForm,
  submitting,
  formError,
  onSubmit,
  onClose,
}) => {
  const inputCls =
    'w-full min-w-0 px-3 py-2 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 min-h-[42px] lg:min-h-[34px] text-base lg:text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-teal-600 transition-colors';

  const blocks: SalonPagedFormBlock[] = [
    {
      id: 'gc-amount-code',
      content: (
        <div className="space-y-2.5">
          <div>
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Gift Card Value (₹) *
            </label>
            <input
              type="number"
              required
              min={1}
              step="1"
              value={form.initialBalance}
              onChange={(e) => setForm((p) => ({ ...p, initialBalance: e.target.value }))}
              className={`${inputCls} font-bold tabular-nums`}
            />
            <div className="flex items-center gap-1.5 flex-wrap pt-1.5">
              {[1000, 2000, 5000, 10000].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, initialBalance: String(val) }))}
                  className={`px-2 py-0.5 rounded-lg text-[10.5px] font-semibold tabular-nums cursor-pointer transition ${
                    Number(form.initialBalance) === val
                      ? 'bg-teal-700 text-white'
                      : 'bg-white/75 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-300 border border-slate-200/85 dark:border-white/10'
                  }`}
                >
                  ₹{val.toLocaleString('en-IN')}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Payment Method
            </label>
            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { id: 'upi', label: 'UPI' },
                  { id: 'cash', label: 'Cash' },
                  { id: 'card', label: 'Card' },
                  { id: 'complimentary', label: 'Complimentary' },
                ] as const
              ).map((pm) => (
                <button
                  key={pm.id}
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, paymentMethod: pm.id }))}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition ${
                    form.paymentMethod === pm.id
                      ? 'bg-teal-700 text-white'
                      : 'bg-white/75 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-300 border border-slate-200/85 dark:border-white/10'
                  }`}
                >
                  {pm.label}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                Custom Code (Optional)
              </label>
              <input
                type="text"
                placeholder="Auto SLN-GC code"
                value={form.code}
                onChange={(e) => setForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                className={`${inputCls} font-mono uppercase placeholder:normal-case placeholder:font-sans`}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                Expiry Date (or {form.validityDays || '365'}d)
              </label>
              <SalonDatePicker
                value={form.expiresAt}
                onValueChange={(val) => setForm((p) => ({ ...p, expiresAt: val }))}
                placeholder="Default 365 days"
                className={inputCls}
              />
            </div>
          </div>
        </div>
      ),
    },
    {
      id: 'gc-people',
      content: (
        <div className="space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                Purchaser Name
              </label>
              <input
                type="text"
                placeholder="Buyer full name"
                value={form.purchaserName}
                onChange={(e) => setForm((p) => ({ ...p, purchaserName: e.target.value }))}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                Recipient Name
              </label>
              <input
                type="text"
                placeholder="Giftee name"
                value={form.recipientName}
                onChange={(e) => setForm((p) => ({ ...p, recipientName: e.target.value }))}
                className={inputCls}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                Recipient Phone
              </label>
              <input
                type="tel"
                placeholder="+91 98..."
                value={form.recipientPhone}
                onChange={(e) => setForm((p) => ({ ...p, recipientPhone: e.target.value }))}
                className={`${inputCls} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                Notes / Occasion
              </label>
              <input
                type="text"
                placeholder="Bridal gift, Diwali, Birthday"
                value={form.notes}
                onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                className={inputCls}
              />
            </div>
          </div>
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col flex-1 h-full min-h-0 max-h-full overflow-hidden">
      <div className="shrink-0 px-4 pt-3.5 pb-2 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-[15px] font-bold text-slate-900 dark:text-white leading-tight">
            Issue Gift Card
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-tight mt-0.5">
            Generates redeemable salon voucher &amp; scannable QR code
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close issue gift card drawer"
          className="tahoe-touch-target w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <SalonPagedForm
        blocks={blocks}
        resetKey="issue-gift-card"
        onSubmit={onSubmit}
        onCancel={onClose}
        submitLabel="Issue Gift Card"
        submittingLabel="Issuing..."
        isSubmitting={submitting}
        topBanner={
          formError ? (
            <div className="rounded-xl bg-amber-50/95 dark:bg-amber-950/60 border border-amber-200/90 dark:border-amber-800/60 px-3 py-2 text-[11px] font-medium text-amber-950 dark:text-amber-100">
              {formError}
            </div>
          ) : undefined
        }
        footerClassName="!bg-transparent !border-t-0"
      />
    </div>
  );
};

interface SalonGiftCardInspectorDrawerProps {
  card: SalonGiftCard;
  nowRefMs?: number;
  onClose: () => void;
  onVoidCard: (card: SalonGiftCard, anchorEl: HTMLElement | null) => void;
}

export const SalonGiftCardInspectorDrawer: React.FC<SalonGiftCardInspectorDrawerProps> = ({
  card,
  nowRefMs,
  onClose,
  onVoidCard,
}) => {
  const [copiedCode, setCopiedCode] = useState(false);
  const effStatus = resolveEffectiveGiftCardStatus(card, nowRefMs);
  const badge = getGiftCardStatusBadge(effStatus);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(card.code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="flex flex-col flex-1 h-full min-h-0 max-h-full overflow-hidden">
      <div className="shrink-0 px-4 pt-3.5 pb-2 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-mono font-bold text-[15px] text-slate-900 dark:text-white">
              {card.code}
            </h3>
            <span className={badge.cls}>{badge.label}</span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
            {card.recipientName || card.purchaserName || 'Salon Gift Voucher'}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close gift card inspector"
          className="tahoe-touch-target w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none px-4 pb-3 space-y-2.5">
        {/* Scannable QR Code Card */}
        <div className="rounded-2xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 p-3 flex items-center gap-3">
          <div className="p-1.5 rounded-xl bg-white border border-slate-200/80 shrink-0">
            <SalonQrSvg
              value={card.code}
              size={84}
              accentColor="#0f766e"
              ariaLabel={`QR code for gift card ${card.code}`}
            />
          </div>
          <div className="min-w-0 flex-1 space-y-1.5">
            <div>
              <div className="text-[10.5px] font-medium text-slate-500 dark:text-zinc-400">
                Available Balance
              </div>
              <div className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums">
                ₹{Math.round(card.remainingBalance || 0).toLocaleString('en-IN')}
              </div>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="min-h-[30px] px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copiedCode ? (
                <Check className="w-3 h-3 text-emerald-600" />
              ) : (
                <Copy className="w-3 h-3" />
              )}
              <span>{copiedCode ? 'Copied Code' : 'Copy Code'}</span>
            </button>
          </div>
        </div>

        <SalonInspectorOverviewCard title="Gift Card Details">
          <SalonInspectorKvRow
            label="Initial Value"
            value={`₹${Math.round(card.initialBalance || 0).toLocaleString('en-IN')}`}
            tabular
          />
          <SalonInspectorKvRow
            label="Remaining Balance"
            value={`₹${Math.round(card.remainingBalance || 0).toLocaleString('en-IN')}`}
            emphasis
            tabular
          />
          <SalonInspectorKvRow
            label="Expires On"
            value={formatCardDate(card.expiresAt)}
            tabular
          />
          <SalonInspectorKvRow
            label="Purchaser"
            value={card.purchaserName?.trim() || null}
          />
          <SalonInspectorKvRow
            label="Recipient"
            value={card.recipientName?.trim() || null}
          />
          <SalonInspectorKvRow
            label="Recipient Phone"
            value={card.recipientPhone?.trim() || null}
            tabular
          />
          <SalonInspectorKvRow
            label="Issued By"
            value={card.issuedBy?.trim() || null}
          />
          <SalonInspectorKvRow
            label="Payment Method"
            value={
              card.paymentMethod
                ? card.paymentMethod === 'upi'
                  ? 'UPI'
                  : card.paymentMethod.charAt(0).toUpperCase() + card.paymentMethod.slice(1)
                : null
            }
          />
          <SalonInspectorKvRow
            label="Notes"
            value={card.notes?.trim() || null}
          />
        </SalonInspectorOverviewCard>

        {Array.isArray(card.redemptions) && card.redemptions.length > 0 && (
          <div className="rounded-2xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
            <div className="text-xs font-semibold text-slate-900 dark:text-white">
              Redemption History ({card.redemptions.length})
            </div>
            <div className="space-y-1.5">
              {card.redemptions.map((r, idx) => (
                <div
                  key={`${r.invoiceId || idx}-${r.redeemedAt}`}
                  className="flex items-center justify-between gap-2 text-[11px] py-1 border-b last:border-b-0 border-slate-100 dark:border-white/[0.06] tabular-nums"
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-slate-800 dark:text-zinc-200">
                      {r.invoiceId || 'POS Redemption'}
                    </span>
                    <span className="text-slate-400 ml-1.5">
                      {formatCardDate(r.redeemedAt)}
                    </span>
                  </div>
                  <span className="font-bold text-rose-600 dark:text-rose-400 shrink-0">
                    −₹{Math.round(r.amount || 0).toLocaleString('en-IN')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="shrink-0 px-4 py-3 flex items-center justify-end gap-2 !bg-transparent !border-t-0">
        {effStatus === 'active' && (
          <RoleGuard allowed={['SUPER_ADMIN', 'TENANT_ADMIN', 'OWNER', 'MANAGER']}>
            <button
              type="button"
              onClick={(e) => onVoidCard(card, e.currentTarget)}
              className="tahoe-touch-target min-h-[44px] lg:min-h-[34px] px-3.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/12 dark:hover:bg-rose-500/20 border border-rose-200/80 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Ban className="w-3.5 h-3.5 shrink-0" />
              <span>Void Card</span>
            </button>
          </RoleGuard>
        )}
        <button
          type="button"
          onClick={onClose}
          className="tahoe-touch-target ml-auto min-h-[44px] lg:min-h-[34px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer"
        >
          Done
        </button>
      </div>
    </div>
  );
};
