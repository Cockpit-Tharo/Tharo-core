'use client';

import React from 'react';
import {
  Building2,
  ClipboardCheck,
  Edit2,
  PackageCheck,
  Plus,
  Trash2,
  Truck,
} from 'lucide-react';
import { SalonPurchaseOrder, SalonSupplier } from '@/types/salon';
import {
  SALON_MOBILE_CARD_GRID_CLASS,
  SalonSortState,
  SalonSortableHeader,
} from '../shared/SalonToolbarPrimitives';
import { SalonSegmentedControl } from '../shared/SalonSegmentedControl';
import { SalonViewActionButton } from '../shared/SalonInspectorPrimitives';
import { SalonPhoneInline, SalonEmailInline } from '../shared/salonPhone';
import {
  OrderSortField,
  SupplierSortField,
  formatInr,
  formatShortDate,
  getPoStatusMeta,
} from './inventoryHelpers';

interface InventoryOrdersViewProps {
  ordersSection: 'purchase_orders' | 'suppliers';
  onChangeOrdersSection: (next: 'purchase_orders' | 'suppliers') => void;
  purchaseOrders: SalonPurchaseOrder[];
  totalOrdersCount: number;
  paginatedOrders: SalonPurchaseOrder[];
  suppliers: SalonSupplier[];
  totalSuppliersCount: number;
  paginatedSuppliers: SalonSupplier[];
  activeOrderId: string | null;
  activeSupplierId?: string | null;
  orderSort: SalonSortState<OrderSortField>;
  onSortOrder: (field: OrderSortField) => void;
  supplierSort: SalonSortState<SupplierSortField>;
  onSortSupplier: (field: SupplierSortField) => void;
  canvasRef?: React.RefObject<HTMLDivElement | null>;
  onInspectOrder: (po: SalonPurchaseOrder) => void;
  onEditOrder?: (po: SalonPurchaseOrder) => void;
  onReceiveOrder: (po: SalonPurchaseOrder) => void;
  onCreateOrder: (supplier?: SalonSupplier) => void;
  onInspectSupplier: (supplier: SalonSupplier) => void;
  onCreateSupplier: () => void;
  onEditSupplier: (supplier: SalonSupplier) => void;
  onDeleteSupplier: (supplier: SalonSupplier, anchorEl: HTMLElement) => void;
  onResetFilters: () => void;
}

export const InventoryOrdersView: React.FC<InventoryOrdersViewProps> = ({
  ordersSection,
  onChangeOrdersSection,
  purchaseOrders,
  totalOrdersCount,
  paginatedOrders,
  suppliers,
  totalSuppliersCount,
  paginatedSuppliers,
  activeOrderId,
  activeSupplierId,
  orderSort,
  onSortOrder,
  supplierSort,
  onSortSupplier,
  onInspectOrder,
  onEditOrder,
  onReceiveOrder,
  onCreateOrder,
  onInspectSupplier,
  onCreateSupplier,
  onEditSupplier,
  onDeleteSupplier,
  onResetFilters,
}) => {
  return (
    <div className="@container lg:flex-1 lg:min-h-0 flex flex-col gap-2.5">
      {/* Compact Sub-View Switcher: Purchase Orders vs Suppliers */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 shrink-0">
        <SalonSegmentedControl<'purchase_orders' | 'suppliers'>
          layoutId="inv-orders-sub-switcher"
          ariaLabel="Orders section"
          value={ordersSection}
          onChange={onChangeOrdersSection}
          options={[
            {
              value: 'purchase_orders',
              label: (
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Truck className="w-3.5 h-3.5" />
                  <span>Purchase Orders ({purchaseOrders.length})</span>
                </span>
              ),
            },
            {
              value: 'suppliers',
              label: (
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Building2 className="w-3.5 h-3.5" />
                  <span>Suppliers ({suppliers.length})</span>
                </span>
              ),
            },
          ]}
        />
      </div>

      {ordersSection === 'purchase_orders' ? (
        purchaseOrders.length === 0 ? (
          <div className="p-10 text-center rounded-2xl salon-tahoe-table-shell space-y-3">
            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-slate-500 dark:text-zinc-400 mx-auto flex items-center justify-center">
              <Truck className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {totalOrdersCount > 0 ? 'No matching purchase orders' : 'No purchase orders yet'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-md mx-auto">
                {totalOrdersCount > 0
                  ? 'No purchase orders match your active filters or search query'
                  : 'Create a purchase order for low-stock SKUs, mark it ordered, and confirm physical deliveries via GRN to update stock and log expenses automatically'}
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-1">
              {totalOrdersCount > 0 && (
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="h-8 px-3.5 rounded-xl border border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.05] hover:bg-slate-50 dark:hover:bg-white/[0.09] text-xs font-semibold text-slate-700 dark:text-zinc-200 transition cursor-pointer"
                >
                  Reset Filters
                </button>
              )}
              <button
                type="button"
                onClick={() => onCreateOrder()}
                className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create Purchase Order</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Mobile PO Cards */}
            <div className={`${SALON_MOBILE_CARD_GRID_CLASS} pb-2`}>
              {paginatedOrders.map((po) => {
                const statusMeta = getPoStatusMeta(po.status);
                const orderedUnits = po.items.reduce((s, i) => s + Number(i.orderedQty || 0), 0);
                const receivedUnits = po.items.reduce((s, i) => s + Number(i.receivedQty || 0), 0);
                const canReceive = po.status === 'ordered' || po.status === 'partially_received' || po.status === 'draft';
                const isCardSelected = activeOrderId === po._id;
                return (
                  <div
                    key={`mob_po_${po._id}`}
                    data-salon-selected={isCardSelected ? 'true' : undefined}
                    onClick={() => onInspectOrder(po)}
                    className={`p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5 cursor-pointer ${
                      isCardSelected ? 'salon-card-selected' : ''
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-start justify-between gap-1.5">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                            {po.poNumber}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                            {po.supplierName}
                          </div>
                        </div>
                        <span className={statusMeta.cls}>
                          {statusMeta.label}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-zinc-300 tabular-nums">
                        <span>
                          {po.items.length} SKU{po.items.length === 1 ? '' : 's'} · {receivedUnits}/{orderedUnits} rcvd
                        </span>
                        <span className="font-bold text-slate-900 dark:text-white">
                          {Number(po.totalAmount || 0) > 0 ? formatInr(po.totalAmount) : 'Qty only'}
                        </span>
                      </div>
                    </div>
                    <div
                      className="pt-1.5 border-t border-slate-100 dark:border-white/[0.08] flex items-center justify-between gap-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums">
                        ETA {formatShortDate(po.expectedDeliveryDate)}
                      </span>
                      <div className="flex items-center gap-1">
                        {(po.status === 'draft' || po.status === 'ordered') && onEditOrder && (
                          <button
                            type="button"
                            onClick={() => onEditOrder(po)}
                            aria-label={`Edit ${po.poNumber}`}
                            className="tahoe-touch-target h-7 px-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] text-slate-700 dark:text-zinc-200 text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Edit2 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                        )}
                        {canReceive && (
                          <button
                            type="button"
                            onClick={() => onReceiveOrder(po)}
                            className="tahoe-touch-target h-7 px-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <PackageCheck className="w-3 h-3" />
                            <span>GRN</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop PO Table */}
            <div className="hidden md:flex md:flex-col h-fit max-h-full lg:min-h-0 rounded-2xl salon-tahoe-table-shell overflow-hidden">
              <div className="overflow-x-auto lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                    <tr className="bg-slate-50/70 dark:bg-[#181920]/70 border-b border-slate-200/80 dark:border-white/[0.08] text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                      <th className="py-2.5 px-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                        <SalonSortableHeader
                          label="PO & Supplier"
                          direction={orderSort.field === 'po' ? orderSort.direction : null}
                          onClick={() => onSortOrder('po')}
                        />
                      </th>
                      <th className="hidden @[640px]:table-cell py-2.5 px-2.5 @[960px]:px-3 text-center align-middle whitespace-nowrap">
                        Line Items
                      </th>
                      <th className="hidden @[780px]:table-cell py-2.5 px-2.5 @[960px]:px-3 text-center align-middle whitespace-nowrap">
                        <SalonSortableHeader
                          label="Expected Delivery"
                          direction={orderSort.field === 'eta' ? orderSort.direction : null}
                          onClick={() => onSortOrder('eta')}
                        />
                      </th>
                      <th className="py-2.5 px-2.5 @[960px]:px-3 text-center align-middle whitespace-nowrap">
                        <SalonSortableHeader
                          label="Status"
                          direction={orderSort.field === 'status' ? orderSort.direction : null}
                          onClick={() => onSortOrder('status')}
                        />
                      </th>
                      <th className="py-2.5 px-2.5 @[960px]:px-3 text-center align-middle whitespace-nowrap">
                        <SalonSortableHeader
                          label="Total Amount"
                          direction={orderSort.field === 'total' ? orderSort.direction : null}
                          onClick={() => onSortOrder('total')}
                        />
                      </th>
                      <th className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                    {paginatedOrders.map((po) => {
                      const statusMeta = getPoStatusMeta(po.status);
                      const orderedUnits = po.items.reduce((s, i) => s + Number(i.orderedQty || 0), 0);
                      const receivedUnits = po.items.reduce((s, i) => s + Number(i.receivedQty || 0), 0);
                      const canReceive =
                        po.status === 'draft' ||
                        po.status === 'ordered' ||
                        po.status === 'partially_received';

                      return (
                        <tr
                          key={po._id}
                          onClick={() => onInspectOrder(po)}
                          className={`cursor-pointer transition ${
                            activeOrderId === po._id
                              ? 'bg-teal-50/50 dark:bg-teal-950/20'
                              : 'hover:bg-slate-50/70 dark:hover:bg-white/[0.04]'
                          }`}
                        >
                          <td className="py-2.5 px-3 @[960px]:px-4 text-left align-middle">
                            <div className="font-semibold text-[13px] text-slate-900 dark:text-white tabular-nums">
                              {po.poNumber}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words mt-0.5">
                              {po.supplierName}
                            </div>
                            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5 @[640px]:hidden">
                              <span className="font-semibold">Items:</span> {po.items.length} SKUs ({receivedUnits}/{orderedUnits})
                            </div>
                          </td>

                          <td className="hidden @[640px]:table-cell py-2.5 px-2.5 @[960px]:px-3 text-center align-middle tabular-nums">
                            <div className="font-semibold text-slate-800 dark:text-zinc-200">
                              {po.items.length} SKU{po.items.length === 1 ? '' : 's'}
                            </div>
                            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-0.5">
                              {receivedUnits} / {orderedUnits} units received
                            </div>
                          </td>

                          <td className="hidden @[780px]:table-cell py-2.5 px-2.5 @[960px]:px-3 text-center align-middle tabular-nums text-slate-600 dark:text-zinc-300">
                            <div>{formatShortDate(po.expectedDeliveryDate)}</div>
                            <div className="text-[10.5px] text-slate-400 dark:text-zinc-500 mt-0.5">
                              Created {formatShortDate(po.createdAt)}
                            </div>
                          </td>

                          <td className="py-2.5 px-2.5 @[960px]:px-3 text-center align-middle">
                            <span className={statusMeta.cls}>
                              {statusMeta.label}
                            </span>
                          </td>

                          <td className="py-2.5 px-2.5 @[960px]:px-3 text-center align-middle tabular-nums">
                            {Number(po.totalAmount || 0) > 0 || (po.grnReceipts?.length || 0) > 0 ? (
                              <>
                                <div className="font-bold text-slate-900 dark:text-white">
                                  {formatInr(po.totalAmount)}
                                </div>
                                <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-0.5">
                                  {po.linkedExpenseId ? 'Expense linked' : `GST ${formatInr(po.taxAmount)}`}
                                </div>
                              </>
                            ) : (
                              <>
                                <div className="font-medium text-slate-600 dark:text-zinc-300">
                                  —
                                </div>
                                <div className="text-[10.5px] text-slate-400 dark:text-zinc-500 mt-0.5">
                                  Qty only
                                </div>
                              </>
                            )}
                          </td>

                          <td
                            className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex flex-nowrap items-center justify-center gap-1">
                              <SalonViewActionButton
                                isSelected={activeOrderId === po._id}
                                onClick={() => onInspectOrder(po)}
                                label={`View ${po.poNumber}`}
                              />
                              {(po.status === 'draft' || po.status === 'ordered') && onEditOrder && (
                                <button
                                  type="button"
                                  onClick={() => onEditOrder(po)}
                                  data-tahoe-tooltip="Edit PO quantities or supplier"
                                  aria-label={`Edit ${po.poNumber}`}
                                  className="tahoe-touch-target relative w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {canReceive ? (
                                <button
                                  type="button"
                                  onClick={() => onReceiveOrder(po)}
                                  data-tahoe-tooltip="Verify & Receive GRN"
                                  aria-label={`Receive GRN for ${po.poNumber}`}
                                  className="tahoe-touch-target relative h-7 px-2 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer"
                                >
                                  <ClipboardCheck className="w-3 h-3" />
                                  <span>GRN</span>
                                </button>
                              ) : (
                                <span className="text-[11px] text-slate-400 dark:text-zinc-500">
                                  Closed
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )
      ) : suppliers.length === 0 ? (
        <div className="p-10 text-center rounded-2xl salon-tahoe-table-shell space-y-3">
          <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-slate-500 dark:text-zinc-400 mx-auto flex items-center justify-center">
            <Building2 className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {totalSuppliersCount > 0 ? 'No matching suppliers' : 'No suppliers saved yet'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-md mx-auto">
              {totalSuppliersCount > 0
                ? 'No suppliers match your active search query'
                : 'Add your distributors and brand vendors to pre-fill purchase orders, track lead times, and link GSTIN details'}
            </p>
          </div>
          <div className="flex items-center justify-center gap-2 pt-1">
            {totalSuppliersCount > 0 && (
              <button
                type="button"
                onClick={onResetFilters}
                className="h-8 px-3.5 rounded-xl border border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.05] hover:bg-slate-50 dark:hover:bg-white/[0.09] text-xs font-semibold text-slate-700 dark:text-zinc-200 transition cursor-pointer"
              >
                Reset Filters
              </button>
            )}
            <button
              type="button"
              onClick={onCreateSupplier}
              className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{totalSuppliersCount > 0 ? 'Add Supplier' : 'Add First Supplier'}</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Mobile Supplier Cards */}
          <div className={`${SALON_MOBILE_CARD_GRID_CLASS} pb-2`}>
            {paginatedSuppliers.map((sup) => {
              const isCardSelected = activeSupplierId === sup._id;
              return (
              <div
                key={`mob_sup_${sup._id}`}
                data-salon-selected={isCardSelected ? 'true' : undefined}
                onClick={() => onInspectSupplier(sup)}
                className={`p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5 cursor-pointer transition ${
                  isCardSelected ? 'salon-card-selected' : ''
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-1.5">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                        {sup.name}
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words">
                        {[sup.contactPerson, sup.gstin ? `GSTIN ${sup.gstin}` : '']
                          .filter(Boolean)
                          .join(' · ') || 'Distributor'}
                      </div>
                    </div>
                    <span className="px-1.5 py-0.5 rounded-md text-[9.5px] font-semibold border bg-slate-100/80 text-slate-700 border-slate-200/80 dark:bg-white/[0.05] dark:text-zinc-300 dark:border-white/10 tabular-nums shrink-0">
                      {sup.leadTimeDays}d lead
                    </span>
                  </div>
                  <div className="text-[10.5px] text-slate-600 dark:text-zinc-300 tabular-nums space-y-0.5">
                    <div className="flex flex-wrap items-center gap-x-1.5">
                      {sup.phone ? <SalonPhoneInline phone={sup.phone} /> : null}
                      {sup.phone && sup.email ? <span aria-hidden="true">·</span> : null}
                      {sup.email ? <SalonEmailInline email={sup.email} /> : null}
                      {!sup.phone && !sup.email ? <span>No phone/email</span> : null}
                    </div>
                    {sup.notes && (
                      <div className="text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                        {sup.notes}
                      </div>
                    )}
                  </div>
                </div>
                <div className="pt-1.5 border-t border-slate-100 dark:border-white/[0.08] flex items-center justify-between gap-1.5">
                  <span className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                    {sup.paymentTerms.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                  </span>
                  <div
                    className="flex items-center gap-1 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <SalonViewActionButton
                      isSelected={activeSupplierId === sup._id}
                      onClick={() => onInspectSupplier(sup)}
                      label={`View ${sup.name}`}
                    />
                    <button
                      type="button"
                      onClick={() => onCreateOrder(sup)}
                      className="tahoe-touch-target h-7 px-2 rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.05] text-[10.5px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>PO</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditSupplier(sup)}
                      aria-label={`Edit ${sup.name}`}
                      className="tahoe-touch-target w-7 h-7 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white inline-flex items-center justify-center cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => onDeleteSupplier(sup, e.currentTarget)}
                      aria-label={`Archive ${sup.name}`}
                      className="tahoe-touch-target w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 inline-flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
              );
            })}
          </div>

          <div className="hidden md:flex md:flex-col h-fit max-h-full lg:min-h-0 rounded-2xl salon-tahoe-table-shell overflow-hidden">
          <div className="overflow-x-auto lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                <tr className="bg-slate-50/70 dark:bg-[#181920]/70 border-b border-slate-200/80 dark:border-white/[0.08] text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                  <th className="py-2.5 px-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                    <SalonSortableHeader
                      label="Supplier & Contact"
                      direction={supplierSort.field === 'name' ? supplierSort.direction : null}
                      onClick={() => onSortSupplier('name')}
                    />
                  </th>
                  <th className="hidden @[640px]:table-cell py-2.5 px-2.5 @[960px]:px-3 text-center align-middle whitespace-nowrap">
                    Phone &amp; Email
                  </th>
                  <th className="hidden @[800px]:table-cell py-2.5 px-2.5 @[960px]:px-3 text-center align-middle whitespace-nowrap">
                    <SalonSortableHeader
                      label="Terms & Lead Time"
                      direction={supplierSort.field === 'leadTime' ? supplierSort.direction : null}
                      onClick={() => onSortSupplier('leadTime')}
                    />
                  </th>
                  <th className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {paginatedSuppliers.map((sup) => {
                  const isSelected = activeSupplierId === sup._id;
                  return (
                  <tr
                    key={sup._id}
                    onClick={() => onInspectSupplier(sup)}
                    className={`cursor-pointer transition ${
                      isSelected
                        ? 'bg-teal-50/50 dark:bg-teal-950/20'
                        : 'hover:bg-slate-50/70 dark:hover:bg-white/[0.04]'
                    }`}
                  >
                    <td className="py-2.5 px-3 @[960px]:px-4 text-left align-middle">
                      <div className="font-semibold text-[13px] text-slate-900 dark:text-white whitespace-normal break-words">
                        {sup.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                        {[sup.contactPerson, sup.gstin ? `GSTIN ${sup.gstin}` : ''].filter(Boolean).join(' · ') || 'Distributor'}
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5 @[640px]:hidden">
                        <span className="font-semibold">Phone:</span> {sup.phone || '—'}
                      </div>
                    </td>

                    <td className="hidden @[640px]:table-cell py-2.5 px-2.5 @[960px]:px-3 text-center align-middle tabular-nums">
                      <div className="font-medium text-slate-800 dark:text-zinc-200">{sup.phone || '—'}</div>
                      <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-0.5">{sup.email || '—'}</div>
                    </td>

                    <td className="hidden @[800px]:table-cell py-2.5 px-2.5 @[960px]:px-3 text-center align-middle tabular-nums">
                      <div className="font-medium text-slate-800 dark:text-zinc-200">
                        {sup.paymentTerms.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-0.5">
                        {sup.leadTimeDays}d delivery lead
                      </div>
                    </td>

                    <td
                      className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex flex-nowrap items-center justify-center gap-1">
                        <SalonViewActionButton
                          isSelected={isSelected}
                          onClick={() => onInspectSupplier(sup)}
                          label={`View ${sup.name}`}
                        />
                        <button
                          type="button"
                          onClick={() => onCreateOrder(sup)}
                          data-tahoe-tooltip="Create Purchase Order"
                          aria-label={`Create purchase order for ${sup.name}`}
                          className="tahoe-touch-target relative h-7 px-2 rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.05] hover:bg-slate-50 dark:hover:bg-white/[0.1] text-slate-700 dark:text-zinc-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>PO</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditSupplier(sup)}
                          data-tahoe-tooltip="Edit Supplier"
                          aria-label={`Edit ${sup.name}`}
                          className="tahoe-touch-target relative w-7 h-7 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.08] inline-flex items-center justify-center cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => onDeleteSupplier(sup, e.currentTarget)}
                          data-tahoe-tooltip="Archive Supplier"
                          aria-label={`Archive ${sup.name}`}
                          className="tahoe-touch-target relative w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/12 inline-flex items-center justify-center cursor-pointer"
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
        </div>
        </>
      )}
    </div>
  );
};
