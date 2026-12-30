'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Download,
  FileText,
  Info,
  Minus,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { openCashfreeCheckout } from '@/lib/cashfreeClient';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';

export type PaidSkuCode =
  | 'single_wedding'
  | 'season_5_pack'
  | 'agency_pro_15'
  | 'custom_credits'
  | 'addon_dedicated_waba'
  | 'addon_guest_boost_500';

interface CatalogSkuItem {
  skuCode: 'free_sandbox' | PaidSkuCode;
  title: string;
  subtitle: string;
  scope: 'agency' | 'wedding';
  checkoutEnabled: boolean;
  unitPriceInr: number;
  unitPricePaise: number;
  creditsPerUnit: number;
  badge?: string;
  features: string[];
}

interface BillingOrderItem {
  _id: string;
  orderId: string;
  weddingId?: string | null;
  skuCode: PaidSkuCode;
  skuTitle: string;
  quantity: number;
  subtotalPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalPaise: number;
  amountInr: number;
  status: 'PENDING' | 'PAID' | 'FAILED' | 'EXPIRED' | 'REFUNDED';
  invoiceNumber?: string | null;
  hasInvoicePdf?: boolean;
  cfPaymentId?: string | null;
  fulfilledAt?: string | null;
  failureReason?: string | null;
  createdAt: string;
}

interface WeddingOptionItem {
  _id: string;
  title: string;
  status: string;
  wabaAddonUnlocked?: boolean;
  guestCapBoost?: number;
}

interface GstProfile {
  legalName: string;
  agencyName: string;
  gstin: string;
  billingStateCode: string;
  billingStateName: string;
  billingAddress: string;
  taxType: 'CGST_SGST' | 'IGST';
  cgstRatePct: number;
  sgstRatePct: number;
  igstRatePct: number;
  placeOfSupply: string;
}

interface WeddingBillingCheckoutPanelProps {
  compact?: boolean;
  preselectedWeddingId?: string | null;
  isSuperAdmin?: boolean;
  onEntitledChange?: () => Promise<void> | void;
}

function formatInrFromPaise(paise: number): string {
  const inr = Math.round(Number(paise || 0)) / 100;
  return `₹${inr.toLocaleString('en-IN', {
    minimumFractionDigits: inr % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

function resolveClientCustomCreditUnitPaise(qty: number): number {
  if (qty >= 15) return 666600;
  if (qty >= 5) return 799900;
  return 999900;
}

function computeClientGstPreview(subtotalPaise: number, taxType: 'CGST_SGST' | 'IGST') {
  const safeSub = Math.max(0, Math.round(subtotalPaise));
  if (taxType === 'CGST_SGST') {
    const cgstPaise = Math.round((safeSub * 9) / 100);
    const sgstPaise = Math.round((safeSub * 9) / 100);
    return { cgstPaise, sgstPaise, igstPaise: 0, totalPaise: safeSub + cgstPaise + sgstPaise };
  }
  const igstPaise = Math.round((safeSub * 18) / 100);
  return { cgstPaise: 0, sgstPaise: 0, igstPaise, totalPaise: safeSub + igstPaise };
}

export function WeddingBillingCheckoutPanel({
  compact = false,
  preselectedWeddingId = null,
  isSuperAdmin = false,
  onEntitledChange,
}: WeddingBillingCheckoutPanelProps) {
  const [loading, setLoading] = useState(true);
  const [catalog, setCatalog] = useState<any>(null);
  const [selectedSku, setSelectedSku] = useState<PaidSkuCode>('season_5_pack');
  const [customQtyInput, setCustomQtyInput] = useState<string>('5');
  const [selectedWeddingId, setSelectedWeddingId] = useState<string>(preselectedWeddingId || '');
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [verifyingOrderId, setVerifyingOrderId] = useState<string | null>(null);
  const [downloadingOrderId, setDownloadingOrderId] = useState<string | null>(null);
  const [mockPendingOrder, setMockPendingOrder] = useState<{
    orderId: string;
    paymentSessionId: string;
    amountInr: number;
  } | null>(null);
  const [banner, setBanner] = useState<{
    tone: 'success' | 'error' | 'info';
    text: string;
    orderId?: string;
    invoiceNumber?: string | null;
  } | null>(null);

  const customQty = useMemo(
    () => Math.min(100, Math.max(1, Math.floor(Number(customQtyInput) || 1))),
    [customQtyInput]
  );

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const data = await weddingApiFetch('/planner/billing/catalog');
      setCatalog(data);
      const list: WeddingOptionItem[] = data?.weddings || [];
      if (list.length > 0) {
        setSelectedWeddingId((prev) => {
          if (prev && list.some((w) => w._id === prev)) return prev;
          if (preselectedWeddingId && list.some((w) => w._id === preselectedWeddingId)) {
            return preselectedWeddingId;
          }
          return list[0]._id;
        });
      }
    } catch (err: any) {
      setBanner({ tone: 'error', text: err?.message || 'Unable to load billing catalog.' });
    } finally {
      setLoading(false);
    }
  }, [preselectedWeddingId]);

  const handleVerifyOrder = useCallback(
    async (orderId: string, silentIfPending = false) => {
      setVerifyingOrderId(orderId);
      try {
        const res = await weddingApiFetch(
          `/planner/billing/orders/${encodeURIComponent(orderId)}/verify`
        );
        const ord: BillingOrderItem | undefined = res?.order;
        if (ord?.status === 'PAID') {
          setMockPendingOrder(null);
          setBanner({
            tone: 'success',
            text: `Payment confirmed for ${ord.skuTitle}. GST Invoice ${ord.invoiceNumber || ''} is ready.`,
            orderId: ord.orderId,
            invoiceNumber: ord.invoiceNumber,
          });
          await Promise.all([loadCatalog(), Promise.resolve(onEntitledChange?.())]);
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new Event('tharo:wedding-billing-updated'));
          }
        } else if (ord?.status === 'FAILED' || ord?.status === 'EXPIRED') {
          setBanner({
            tone: 'error',
            text: ord.failureReason || `Order ${ord.orderId} marked ${ord.status}.`,
          });
          await loadCatalog();
        } else if (!silentIfPending) {
          setBanner({
            tone: 'info',
            text: `Order ${orderId} is still ${ord?.status || 'PENDING'} at Cashfree.`,
          });
        }
      } catch (err: any) {
        setBanner({ tone: 'error', text: err?.message || 'Could not verify order status.' });
      } finally {
        setVerifyingOrderId(null);
      }
    },
    [loadCatalog, onEntitledChange]
  );

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  // Auto-refresh whenever agency GSTIN / billing state updates in Settings
  useEffect(() => {
    const onAgencyUpdated = () => {
      void loadCatalog();
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('tharo:wedding-agency-updated', onAgencyUpdated);
      return () => window.removeEventListener('tharo:wedding-agency-updated', onAgencyUpdated);
    }
    return undefined;
  }, [loadCatalog]);

  // Handle Cashfree redirect return (?wedding_order_id=wed_ord_...)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      const returnOrderId = url.searchParams.get('wedding_order_id');
      if (returnOrderId && returnOrderId.startsWith('wed_ord_')) {
        void handleVerifyOrder(returnOrderId);
        url.searchParams.delete('wedding_order_id');
        window.history.replaceState({}, '', url.toString());
      }
    } catch {
      // Ignore URL parse error
    }
  }, [handleVerifyOrder]);

  const handleDownloadInvoice = async (orderId: string) => {
    setDownloadingOrderId(orderId);
    try {
      const res = await weddingApiFetch(
        `/planner/billing/invoices/${encodeURIComponent(orderId)}/pdf`
      );
      if (res?.downloadUrl && typeof window !== 'undefined') {
        window.open(res.downloadUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err: any) {
      setBanner({ tone: 'error', text: err?.message || 'Unable to generate GST Invoice PDF.' });
    } finally {
      setDownloadingOrderId(null);
    }
  };

  const skus: CatalogSkuItem[] = catalog?.skus || [];
  const planSkus = skus.filter(
    (s) =>
      s.scope === 'agency' &&
      s.checkoutEnabled &&
      s.skuCode !== 'custom_credits'
  );
  const freeSandboxSku = skus.find((s) => s.skuCode === 'free_sandbox');
  const addonSkus = skus.filter((s) => s.scope === 'wedding' && s.checkoutEnabled);
  const weddingsList: WeddingOptionItem[] = catalog?.weddings || [];
  const orders: BillingOrderItem[] = catalog?.orders || [];
  const gstProfile: GstProfile | null = catalog?.gstProfile || null;
  const entitlements = catalog?.entitlements || {};

  const selectedWedding = useMemo(
    () => weddingsList.find((w) => w._id === selectedWeddingId) || null,
    [weddingsList, selectedWeddingId]
  );

  const selectedSkuDef = useMemo(
    () => skus.find((s) => s.skuCode === selectedSku) || null,
    [skus, selectedSku]
  );

  const isAddonSku = selectedSkuDef?.scope === 'wedding';
  const isWabaAlreadyUnlocked =
    selectedSku === 'addon_dedicated_waba' && Boolean(selectedWedding?.wabaAddonUnlocked);

  const activeSubtotalPaise = useMemo(() => {
    if (selectedSku === 'custom_credits') {
      return resolveClientCustomCreditUnitPaise(customQty) * customQty;
    }
    return selectedSkuDef?.unitPricePaise || 0;
  }, [selectedSku, selectedSkuDef, customQty]);

  const gstPreview = useMemo(
    () => computeClientGstPreview(activeSubtotalPaise, gstProfile?.taxType || 'IGST'),
    [activeSubtotalPaise, gstProfile?.taxType]
  );

  const canCheckout =
    isSuperAdmin &&
    !checkoutBusy &&
    activeSubtotalPaise > 0 &&
    (!isAddonSku || (Boolean(selectedWeddingId) && !isWabaAlreadyUnlocked));

  const handleStartCheckout = async () => {
    if (!canCheckout) return;
    setCheckoutBusy(true);
    setBanner(null);
    setMockPendingOrder(null);
    try {
      const returnUrl =
        typeof window !== 'undefined' ? window.location.href : undefined;
      const res = await weddingApiFetch('/planner/billing/checkout', {
        method: 'POST',
        body: JSON.stringify({
          skuCode: selectedSku,
          quantity: selectedSku === 'custom_credits' ? customQty : 1,
          ...(isAddonSku ? { weddingId: selectedWeddingId } : {}),
          ...(returnUrl ? { returnUrl } : {}),
        }),
      });

      if (res?.cashfreeEnv === 'mock' || String(res?.paymentSessionId || '').startsWith('session_mock_')) {
        setMockPendingOrder({
          orderId: res.orderId,
          paymentSessionId: res.paymentSessionId,
          amountInr: res.amountInr,
        });
        setBanner({
          tone: 'info',
          text: `Test order ${res.orderId} created (${formatInrFromPaise(res.totalPaise)}). Tap Verify Order Status after test approval.`,
          orderId: res.orderId,
        });
        await loadCatalog();
        return;
      }

      const cfOutcome = await openCashfreeCheckout({
        paymentSessionId: res.paymentSessionId,
        environment: res.cashfreeEnv === 'production' ? 'production' : 'sandbox',
        redirectTarget: '_modal',
      });

      if (cfOutcome.outcome === 'completed') {
        await handleVerifyOrder(res.orderId);
      } else if (cfOutcome.outcome === 'dismissed') {
        await handleVerifyOrder(res.orderId, true);
        setBanner({
          tone: 'info',
          text: 'Checkout window closed. If you completed UPI/card payment, tap Verify below to sync your credits.',
          orderId: res.orderId,
        });
      } else if (cfOutcome.outcome === 'error') {
        setBanner({
          tone: 'error',
          text: cfOutcome.message || 'Cashfree payment could not be completed.',
          orderId: res.orderId,
        });
        await loadCatalog();
      }
    } catch (err: any) {
      setBanner({
        tone: 'error',
        text: err?.message || 'Unable to start Cashfree checkout.',
      });
    } finally {
      setCheckoutBusy(false);
    }
  };

  if (loading && !catalog) {
    return (
      <div className="p-5 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
        <RefreshCw className="w-4 h-4 animate-spin text-teal-600" />
        <span>Loading INR Plans, GST &amp; Cashfree Checkout</span>
      </div>
    );
  }

  return (
    <div className="space-y-4 min-w-0">
      {banner && (
        <div
          className={`rounded-2xl px-3.5 py-2.5 text-xs border flex flex-wrap items-center justify-between gap-2 ${
            banner.tone === 'error'
              ? 'bg-rose-50/90 dark:bg-rose-950/35 border-rose-200 dark:border-rose-500/30 text-rose-900 dark:text-rose-200'
              : banner.tone === 'success'
              ? 'bg-emerald-50/90 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-500/30 text-emerald-950 dark:text-emerald-200'
              : 'bg-amber-500/[0.08] dark:bg-amber-500/[0.11] border-amber-500/25 text-amber-900 dark:text-amber-200'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {banner.tone === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Info className="w-4 h-4 shrink-0" />
            )}
            <span className="min-w-0 break-words">{banner.text}</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {banner.orderId && banner.tone === 'success' && (
              <button
                type="button"
                onClick={() => void handleDownloadInvoice(banner.orderId!)}
                className="min-h-[36px] px-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3 h-3" />
                <span>Invoice PDF</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setBanner(null)}
              aria-label="Dismiss notice"
              className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {mockPendingOrder && (
        <div className="rounded-2xl border border-teal-500/30 bg-teal-50/70 dark:bg-[#17181b] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="min-w-0">
            <div className="font-semibold text-slate-900 dark:text-white">
              Test / Mock Order Ready: <span className="font-mono">{mockPendingOrder.orderId}</span>
            </div>
            <div className="text-[11px] text-slate-600 dark:text-zinc-400">
              Total ₹{mockPendingOrder.amountInr.toLocaleString('en-IN')} · Verify status once payment confirmation arrives.
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleVerifyOrder(mockPendingOrder.orderId)}
            disabled={verifyingOrderId === mockPendingOrder.orderId}
            className="min-h-[44px] px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${verifyingOrderId === mockPendingOrder.orderId ? 'animate-spin' : ''}`} />
            <span>Verify Order Status</span>
          </button>
        </div>
      )}

      {/* Agency Credit Packs */}
      <div className="rounded-2xl bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/[0.09] p-3.5 sm:p-4 space-y-3 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h5 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Wallet className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <span>Agency Event Credit Packs (INR)</span>
            </h5>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
              1 credit = 1 non-demo wedding · Balance:{' '}
              <strong className="text-slate-900 dark:text-white tabular-nums">
                {Number(entitlements.eventCreditsRemaining ?? 0)}
              </strong>{' '}
              · Guest Limit:{' '}
              <strong className="text-slate-900 dark:text-white tabular-nums">
                {Number(entitlements.maxGuestsPerWedding ?? 250).toLocaleString('en-IN')}
              </strong>
            </p>
          </div>
          {freeSandboxSku && entitlements.planType === 'free_sandbox' && (
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10.5px] font-semibold bg-slate-100 dark:bg-[#1c1c22] text-slate-700 dark:text-zinc-300 border border-slate-200/80 dark:border-white/10">
              Starter Trial · Demo (25 guests)
            </span>
          )}
        </div>

        <div className={`grid grid-cols-1 ${compact ? '' : 'md:grid-cols-3'} gap-2.5`}>
          {planSkus.map((sku) => {
            const active = selectedSku === sku.skuCode;
            return (
              <button
                key={sku.skuCode}
                type="button"
                onClick={() => setSelectedSku(sku.skuCode as PaidSkuCode)}
                className={`min-h-[44px] text-left rounded-xl p-3 border transition cursor-pointer flex flex-col justify-between gap-2 ${
                  active
                    ? 'border-teal-600 dark:border-teal-400 bg-teal-50/75 dark:bg-teal-950/30 ring-1 ring-teal-600/30'
                    : 'border-slate-200/85 dark:border-white/10 bg-slate-50/70 dark:bg-[#17181b] hover:border-teal-500/45'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      {sku.title}
                    </span>
                    {sku.badge && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-800 dark:text-amber-300 shrink-0">
                        {sku.badge}
                      </span>
                    )}
                  </div>
                  <div className="text-base font-bold text-teal-700 dark:text-teal-300 tabular-nums">
                    {formatInrFromPaise(sku.unitPricePaise)}{' '}
                    <span className="text-[10.5px] font-medium text-slate-500 dark:text-zinc-400">
                      + 18% GST
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-zinc-300">{sku.subtitle}</p>
                </div>
                <ul className="space-y-0.5 text-[10.5px] text-slate-500 dark:text-zinc-400">
                  {sku.features.slice(0, 3).map((feat) => (
                    <li key={feat} className="truncate">
                      • {feat}
                    </li>
                  ))}
                </ul>
              </button>
            );
          })}
        </div>

        {/* Custom Event Credits Tiered Stepper */}
        <div
          className={`rounded-xl border p-3 transition ${
            selectedSku === 'custom_credits'
              ? 'border-teal-600 dark:border-teal-400 bg-teal-50/75 dark:bg-teal-950/30 ring-1 ring-teal-600/30'
              : 'border-slate-200/85 dark:border-white/10 bg-slate-50/70 dark:bg-[#17181b] hover:border-teal-500/45'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setSelectedSku('custom_credits')}
              className="text-left min-w-0 flex-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 rounded-lg"
            >
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                Custom Event Credits (1–100)
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                Rate: {formatInrFromPaise(resolveClientCustomCreditUnitPaise(customQty))}/credit · Tiered 1–4 (₹9,999), 5–14 (₹7,999), 15+ (₹6,666)
              </div>
            </button>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Decrease credit quantity"
                onClick={() => {
                  setSelectedSku('custom_credits');
                  setCustomQtyInput(String(Math.max(1, customQty - 1)));
                }}
                className="w-11 h-11 md:w-8 md:h-8 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#1c1c22] flex items-center justify-center cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <input
                type="number"
                min={1}
                max={100}
                value={customQtyInput}
                onFocus={() => setSelectedSku('custom_credits')}
                onChange={(e) => setCustomQtyInput(e.target.value)}
                onBlur={() => setCustomQtyInput(String(customQty))}
                aria-label="Custom credit quantity"
                className="w-16 h-11 md:h-8 text-center rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#14151a] text-base md:text-xs font-bold tabular-nums text-slate-900 dark:text-white"
              />
              <button
                type="button"
                aria-label="Increase credit quantity"
                onClick={() => {
                  setSelectedSku('custom_credits');
                  setCustomQtyInput(String(Math.min(100, customQty + 1)));
                }}
                className="w-11 h-11 md:w-8 md:h-8 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#1c1c22] flex items-center justify-center cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Per-Wedding Paid Add-Ons */}
      <div className="rounded-2xl bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/[0.09] p-3.5 sm:p-4 space-y-3 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h5 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>Per-Wedding Paid Add-Ons</span>
            </h5>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
              Unlock Dedicated WhatsApp Sender or +500 guest seats on a specific client wedding
            </p>
          </div>
        </div>

        {weddingsList.length === 0 ? (
          <div className="rounded-xl bg-slate-50 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-3 py-2.5 text-xs text-slate-500 dark:text-zinc-400">
            Create your first live wedding workspace to unlock per-wedding add-ons.
          </div>
        ) : (
          <>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-semibold text-slate-700 dark:text-zinc-300">
                Target Wedding Workspace
              </span>
              <SalonSelect
                value={selectedWeddingId}
                onChange={(e) => setSelectedWeddingId(e.target.value)}
                className="w-full min-h-[44px] md:min-h-0 h-11 md:h-9 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-3 text-base md:text-xs text-slate-900 dark:text-white"
              >
                {weddingsList.map((w) => (
                  <option key={w._id} value={w._id}>
                    {w.title}
                    {w.wabaAddonUnlocked ? ' · Dedicated WA Unlocked' : ''}
                    {w.guestCapBoost ? ` · +${w.guestCapBoost} Guests` : ''}
                  </option>
                ))}
              </SalonSelect>
            </label>

            <div className={`grid grid-cols-1 ${compact ? '' : 'sm:grid-cols-2'} gap-2.5`}>
              {addonSkus.map((sku) => {
                const active = selectedSku === sku.skuCode;
                const unlockedWaba =
                  sku.skuCode === 'addon_dedicated_waba' &&
                  Boolean(selectedWedding?.wabaAddonUnlocked);
                return (
                  <button
                    key={sku.skuCode}
                    type="button"
                    onClick={() => setSelectedSku(sku.skuCode as PaidSkuCode)}
                    className={`min-h-[44px] text-left rounded-xl p-3 border transition cursor-pointer flex flex-col justify-between gap-1.5 ${
                      active
                        ? 'border-teal-600 dark:border-teal-400 bg-teal-50/75 dark:bg-teal-950/30 ring-1 ring-teal-600/30'
                        : 'border-slate-200/85 dark:border-white/10 bg-slate-50/70 dark:bg-[#17181b] hover:border-teal-500/45'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        {sku.skuCode === 'addon_guest_boost_500' ? (
                          <Users className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                        ) : (
                          <ShieldCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                        )}
                        <span>{sku.title}</span>
                      </span>
                      {unlockedWaba && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 shrink-0">
                          Unlocked
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-bold text-teal-700 dark:text-teal-300 tabular-nums">
                      {formatInrFromPaise(sku.unitPricePaise)}{' '}
                      <span className="text-[10.5px] font-medium text-slate-500 dark:text-zinc-400">
                        + 18% GST
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-zinc-300">{sku.subtitle}</p>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Live 18% GST Summary & Checkout Button */}
      <div className="rounded-2xl bg-slate-50/95 dark:bg-[#17181b] border border-slate-200/90 dark:border-white/12 p-3.5 sm:p-4 space-y-3 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold text-slate-900 dark:text-white">
            Order Summary &amp; GST Tax Breakdown
          </div>
          <span className="text-[10.5px] font-medium px-2 py-0.5 rounded-md bg-white dark:bg-[#1c1c22] border border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-300">
            18% GST · {gstProfile?.placeOfSupply || 'Inter-State (IGST)'}
          </span>
        </div>

        <div className="space-y-1.5 text-xs tabular-nums">
          <div className="flex items-center justify-between text-slate-700 dark:text-zinc-300">
            <span className="truncate pr-2">
              {selectedSku === 'custom_credits'
                ? `${customQty} Custom Event ${customQty === 1 ? 'Credit' : 'Credits'}`
                : selectedSkuDef?.title || selectedSku}
              {isAddonSku && selectedWedding ? ` · ${selectedWedding.title}` : ''}
            </span>
            <span className="font-semibold shrink-0">{formatInrFromPaise(activeSubtotalPaise)}</span>
          </div>

          {gstProfile?.taxType === 'CGST_SGST' ? (
            <>
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400">
                <span>CGST (9% Intra-State Maharashtra)</span>
                <span>{formatInrFromPaise(gstPreview.cgstPaise)}</span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400">
                <span>SGST (9% Intra-State Maharashtra)</span>
                <span>{formatInrFromPaise(gstPreview.sgstPaise)}</span>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400">
              <span>IGST (18% Inter-State)</span>
              <span>{formatInrFromPaise(gstPreview.igstPaise)}</span>
            </div>
          )}

          <div className="pt-2 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-between text-sm font-bold text-slate-950 dark:text-white">
            <span>Total Payable (incl. GST)</span>
            <span className="text-teal-700 dark:text-teal-300">
              {formatInrFromPaise(gstPreview.totalPaise)}
            </span>
          </div>
        </div>

        <p className="text-[11px] text-slate-500 dark:text-zinc-400">
          GSTIN: {gstProfile?.gstin || 'Not set (update in Agency Identity for B2B GST credit)'} · Secure payment via Cashfree
        </p>

        {!isSuperAdmin && (
          <p className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
            Only the studio owner (Super Admin) can purchase credits or add-ons.
          </p>
        )}

        <button
          type="button"
          disabled={!canCheckout}
          onClick={() => void handleStartCheckout()}
          className="w-full min-h-[44px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
        >
          <CreditCard className="w-4 h-4 shrink-0" />
          <span>
            {!isSuperAdmin
              ? 'Studio Owner Required for Checkout'
              : checkoutBusy
              ? 'Opening Checkout'
              : isWabaAlreadyUnlocked
              ? 'Dedicated WhatsApp Already Unlocked for This Wedding'
              : `Pay ${formatInrFromPaise(gstPreview.totalPaise)} via Cashfree`}
          </span>
        </button>
      </div>

      {/* Billing History & GST Invoices */}
      <div className="rounded-2xl bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/[0.09] p-3.5 sm:p-4 space-y-3 overflow-hidden">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h5 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <FileText className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <span>Billing History &amp; GST Tax Invoices</span>
            </h5>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              Verified orders automatically generate sequential A4 GST PDF invoices
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadCatalog()}
            className="min-h-[44px] md:min-h-[32px] px-2.5 rounded-xl salon-tahoe-control-pill text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {orders.length === 0 ? (
          <div className="rounded-xl bg-slate-50 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-3 py-5 text-center text-xs text-slate-500 dark:text-zinc-400">
            No Cashfree billing orders yet
          </div>
        ) : (
          <>
            {/* Mobile / Compact Drawer Card Stack */}
            <div className={`space-y-2 ${compact ? '' : 'sm:hidden'}`}>
              {orders.slice(0, 15).map((ord) => (
                <div
                  key={ord.orderId}
                  className="rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/10 p-3 space-y-2 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-white truncate">
                        {ord.skuTitle}
                      </div>
                      <div className="text-[10.5px] font-mono text-slate-500 dark:text-zinc-400 truncate">
                        {ord.invoiceNumber || ord.orderId}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase shrink-0 ${
                        ord.status === 'PAID'
                          ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                          : ord.status === 'REFUNDED'
                          ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                          : ord.status === 'PENDING'
                          ? 'bg-sky-500/15 text-sky-800 dark:text-sky-300'
                          : 'bg-rose-500/15 text-rose-800 dark:text-rose-300'
                      }`}
                    >
                      {ord.status}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-zinc-300 tabular-nums">
                    <span>{new Date(ord.createdAt).toLocaleDateString('en-IN')}</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {formatInrFromPaise(ord.totalPaise)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {ord.status === 'PENDING' && (
                      <button
                        type="button"
                        disabled={verifyingOrderId === ord.orderId}
                        onClick={() => void handleVerifyOrder(ord.orderId)}
                        className="flex-1 min-h-[44px] px-3 rounded-lg salon-tahoe-control-pill text-[11px] font-semibold cursor-pointer"
                      >
                        {verifyingOrderId === ord.orderId ? 'Verifying' : 'Verify Payment'}
                      </button>
                    )}
                    {(ord.status === 'PAID' || ord.status === 'REFUNDED') && (
                      <button
                        type="button"
                        disabled={downloadingOrderId === ord.orderId}
                        onClick={() => void handleDownloadInvoice(ord.orderId)}
                        className="flex-1 min-h-[44px] px-3 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>
                          {downloadingOrderId === ord.orderId
                            ? 'Preparing PDF'
                            : 'Download GST Invoice PDF'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Tablet/Desktop Table */}
            {!compact && (
              <div className="hidden sm:block overflow-x-auto rounded-xl border border-slate-200/80 dark:border-white/[0.08]">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-[#17181b] text-slate-600 dark:text-zinc-400 border-b border-slate-200/80 dark:border-white/[0.08]">
                      <th className="px-3 py-2 text-left font-semibold text-[11px]">Date</th>
                      <th className="px-3 py-2 text-left font-semibold text-[11px]">Item &amp; Invoice</th>
                      <th className="px-3 py-2 text-right font-semibold text-[11px]">GST</th>
                      <th className="px-3 py-2 text-right font-semibold text-[11px]">Total Paid</th>
                      <th className="px-3 py-2 text-center font-semibold text-[11px]">Status</th>
                      <th className="px-3 py-2 text-right font-semibold text-[11px]">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06] tabular-nums">
                    {orders.slice(0, 20).map((ord) => (
                      <tr key={ord.orderId}>
                        <td className="px-3 py-2 text-[11px] text-slate-500 dark:text-zinc-400 whitespace-nowrap">
                          {new Date(ord.createdAt).toLocaleDateString('en-IN')}
                        </td>
                        <td className="px-3 py-2">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {ord.skuTitle}
                          </div>
                          <div className="text-[10.5px] font-mono text-slate-500 dark:text-zinc-400">
                            {ord.invoiceNumber || ord.orderId}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-right text-[11px] text-slate-600 dark:text-zinc-300 whitespace-nowrap">
                          {formatInrFromPaise(
                            ord.cgstPaise + ord.sgstPaise + ord.igstPaise
                          )}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                          {formatInrFromPaise(ord.totalPaise)}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              ord.status === 'PAID'
                                ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                                : ord.status === 'REFUNDED'
                                ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                : ord.status === 'PENDING'
                                ? 'bg-sky-500/15 text-sky-800 dark:text-sky-300'
                                : 'bg-rose-500/15 text-rose-800 dark:text-rose-300'
                            }`}
                          >
                            {ord.status}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap">
                          {ord.status === 'PENDING' ? (
                            <button
                              type="button"
                              disabled={verifyingOrderId === ord.orderId}
                              onClick={() => void handleVerifyOrder(ord.orderId)}
                              className="min-h-[36px] px-2.5 rounded-lg salon-tahoe-control-pill text-[11px] font-semibold cursor-pointer"
                            >
                              {verifyingOrderId === ord.orderId ? 'Verifying' : 'Verify'}
                            </button>
                          ) : ord.status === 'PAID' || ord.status === 'REFUNDED' ? (
                            <button
                              type="button"
                              disabled={downloadingOrderId === ord.orderId}
                              onClick={() => void handleDownloadInvoice(ord.orderId)}
                              className="min-h-[36px] px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>{downloadingOrderId === ord.orderId ? 'PDF' : 'Invoice PDF'}</span>
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
