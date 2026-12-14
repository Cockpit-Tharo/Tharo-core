'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Gift,
  Printer,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { generateUpiUri } from '@/lib/qrCode';
import { sanitizeHref } from '@/lib/sanitizeUrl';
import { SalonInvoice, SalonInvoiceSalonSnapshot } from '@/types/salon';
import {
  SalonTaxInvoiceDocument,
  formatInrCurrency,
  printSalonTaxInvoice,
} from '@/components/salon/invoices/SalonTaxInvoiceDocument';
import { SalonQrSvg } from '@/components/salon/shared/SalonQrSvg';
import { useMobileKeyboardViewport } from '@/hooks/useMobileKeyboardViewport';

interface PublicSalonInvoicePayload {
  success: boolean;
  salon: SalonInvoiceSalonSnapshot;
  invoice: SalonInvoice;
  availableGateways?: {
    cashfree?: boolean;
    razorpay?: boolean;
    upiVpa?: string;
  };
}

interface PublicCheckoutResponse {
  success?: boolean;
  error?: string;
  alreadyPaid?: boolean;
  invoice?: SalonInvoice;
  provider?: 'cashfree' | 'razorpay';
  mode?: 'order' | 'link';
  orderId?: string;
  paymentSessionId?: string;
  paymentLink?: string;
  shortUrl?: string;
  environment?: 'sandbox' | 'production';
  id?: string;
  amount?: number;
  currency?: string;
  keyId?: string;
}

interface PublicVerifyResponse {
  success?: boolean;
  verified?: boolean;
  error?: string;
  invoice?: SalonInvoice;
  enrolledPackages?: Array<{ name: string; totalSessions: number; expiryDate?: string }>;
}

interface RazorpayPaymentResult {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

type GatewayWindow = Window & {
  Cashfree?: (opts: { mode: 'sandbox' | 'production' }) => {
    checkout: (opts: {
      paymentSessionId: string;
      redirectTarget?: '_self' | '_blank' | '_modal';
    }) => Promise<{ error?: { message?: string } } | undefined>;
  };
  Razorpay?: new (opts: {
    key?: string;
    amount: number;
    currency: string;
    name: string;
    description: string;
    order_id: string;
    prefill?: { name?: string; contact?: string; email?: string };
    handler: (res: RazorpayPaymentResult) => void | Promise<void>;
    modal?: { ondismiss?: () => void };
  }) => { open: () => void };
};

function loadGatewayScript(src: string): Promise<boolean> {
  if (typeof document === 'undefined') return Promise.resolve(false);
  const existing = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`);
  if (existing) {
    return Promise.resolve(true);
  }
  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}

function PublicSalonPayContent() {
  useMobileKeyboardViewport();
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const invoiceId = params?.id ? String(params.id) : '';
  const tokenParam = searchParams.get('token') || '';

  const [fetchedKey, setFetchedKey] = useState<string | null>(null);
  const [payload, setPayload] = useState<PublicSalonInvoicePayload | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedMode, setSelectedMode] = useState<'upi' | 'card'>('upi');
  const [selectedGateway, setSelectedGateway] = useState<'cashfree' | 'razorpay'>('cashfree');
  const [capturing, setCapturing] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [gatewayStatusMsg, setGatewayStatusMsg] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [enrolledPackages, setEnrolledPackages] = useState<
    Array<{ name: string; totalSessions: number; expiryDate?: string }>
  >([]);

  const requestKey = `${invoiceId}:${tokenParam}:${refreshTick}`;
  const loading = Boolean(invoiceId) && fetchedKey !== requestKey;

  useEffect(() => {
    if (!invoiceId) return;
    let active = true;
    const qs = tokenParam ? `?token=${encodeURIComponent(tokenParam)}` : '';
    fetch(`/api/salon/public/invoices/${encodeURIComponent(invoiceId)}${qs}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!active) return;
        if (!res.ok || !data?.invoice) {
          setLoadError(data?.error || 'Invoice link could not be loaded.');
          setPayload(null);
        } else {
          const typedData = data as PublicSalonInvoicePayload;
          setPayload(typedData);
          if (typedData.availableGateways) {
            if (!typedData.availableGateways.cashfree && typedData.availableGateways.razorpay) {
              setSelectedGateway('razorpay');
            } else if (typedData.availableGateways.cashfree) {
              setSelectedGateway('cashfree');
            }
          }
          setLoadError(null);
        }
        setFetchedKey(requestKey);
      })
      .catch(() => {
        if (!active) return;
        setLoadError('Unable to reach the payment server. Please retry.');
        setFetchedKey(requestKey);
      });
    return () => {
      active = false;
    };
  }, [invoiceId, tokenParam, requestKey]);

  const upiUri = useMemo(() => {
    if (!payload?.salon?.upiVpa || !payload?.invoice?.totalAmount) return '';
    return generateUpiUri({
      pa: payload.salon.upiVpa,
      pn: payload.salon.branchName || 'Salon',
      am: payload.invoice.totalAmount,
      tn: `${payload.invoice.invoiceId} - ${payload.invoice.clientName}`,
      cu: 'INR',
    });
  }, [payload]);

  const externalPaymentUrl = useMemo(() => {
    const safeUrl = sanitizeHref(payload?.invoice?.paymentLinkUrl);
    if (!safeUrl || safeUrl.includes(`/pay/salon/${invoiceId}`)) return undefined;
    return safeUrl;
  }, [payload?.invoice?.paymentLinkUrl, invoiceId]);

  const buildGatewayHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (typeof window !== 'undefined') {
      const token = window.localStorage.getItem('tharo_jwt_token');
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    }
    return headers;
  };

  const refreshInvoiceStatus = async () => {
    if (!invoiceId) return;
    const qs = tokenParam ? `?token=${encodeURIComponent(tokenParam)}` : '';
    const res = await fetch(`/api/salon/public/invoices/${encodeURIComponent(invoiceId)}${qs}`);
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.invoice) {
      setPayload(data as PublicSalonInvoicePayload);
      if (Array.isArray(data.enrolledPackages)) {
        setEnrolledPackages(data.enrolledPackages);
      }
    }
  };

  const handleInitiateGatewayPayment = async (provider: 'cashfree' | 'razorpay' = selectedGateway) => {
    if (!payload) return;
    setCapturing(true);
    setCaptureError(null);
    setGatewayStatusMsg(null);
    const headers = buildGatewayHeaders();
    const qs = tokenParam ? `?token=${encodeURIComponent(tokenParam)}` : '';
    const encodedId = encodeURIComponent(payload.invoice._id);

    try {
      const checkoutRes = await fetch(`/api/salon/public/invoices/${encodedId}/checkout${qs}`, {
        method: 'POST',
        headers,
        credentials: 'include',
        body: JSON.stringify({
          provider,
          mode: 'order',
          returnUrl: typeof window !== 'undefined' ? window.location.href : undefined,
        }),
      });
      const checkoutData = (await checkoutRes.json().catch(() => ({}))) as PublicCheckoutResponse;

      if (checkoutRes.ok && checkoutData.alreadyPaid && checkoutData.invoice) {
        setPayload((prev) => (prev ? { ...prev, invoice: checkoutData.invoice as SalonInvoice } : prev));
        setGatewayStatusMsg('This invoice is already settled.');
        return;
      }

      if (!checkoutRes.ok || !checkoutData.success) {
        if (externalPaymentUrl) {
          window.location.assign(externalPaymentUrl);
          return;
        }
        throw new Error(checkoutData.error || `Unable to initiate ${provider} checkout.`);
      }

      const activeProvider = checkoutData.provider || provider;

      if (activeProvider === 'cashfree') {
        const safeLink = sanitizeHref(checkoutData.paymentLink || checkoutData.shortUrl);
        if (safeLink && !checkoutData.paymentSessionId) {
          window.location.assign(safeLink);
          return;
        }
        if (checkoutData.paymentSessionId) {
          const loaded = await loadGatewayScript('https://sdk.cashfree.com/js/v3/cashfree.js');
          const gwWindow = window as GatewayWindow;
          if (loaded && typeof gwWindow.Cashfree === 'function') {
            const cashfree = gwWindow.Cashfree({
              mode: checkoutData.environment === 'production' ? 'production' : 'sandbox',
            });
            const sdkResult = await cashfree.checkout({
              paymentSessionId: checkoutData.paymentSessionId,
              redirectTarget: '_modal',
            });
            if (sdkResult?.error?.message) {
              throw new Error(sdkResult.error.message);
            }
            if (checkoutData.orderId) {
              const verifyRes = await fetch(`/api/salon/public/invoices/${encodedId}/verify${qs}`, {
                method: 'POST',
                headers,
                credentials: 'include',
                body: JSON.stringify({
                  provider: 'cashfree',
                  orderId: checkoutData.orderId,
                }),
              });
              const verifyData = (await verifyRes.json().catch(() => ({}))) as PublicVerifyResponse;
              if (!verifyRes.ok || !verifyData.verified) {
                throw new Error(verifyData.error || 'Cashfree payment verification pending.');
              }
              if (verifyData.invoice) {
                setPayload((prev) => (prev ? { ...prev, invoice: verifyData.invoice as SalonInvoice } : prev));
              }
              if (Array.isArray(verifyData.enrolledPackages)) {
                setEnrolledPackages(verifyData.enrolledPackages);
              }
            } else {
              await refreshInvoiceStatus();
            }
            setGatewayStatusMsg('Payment verified! Digital receipt updated.');
            return;
          }
          if (safeLink) {
            window.location.assign(safeLink);
            return;
          }
          throw new Error('Unable to load Cashfree Checkout SDK in browser.');
        }
        throw new Error('Cashfree payment session could not be created.');
      }

      if (!checkoutData.id) {
        if (externalPaymentUrl) {
          window.location.assign(externalPaymentUrl);
          return;
        }
        throw new Error('Razorpay order ID could not be created.');
      }

      const loaded = await loadGatewayScript('https://checkout.razorpay.com/v1/checkout.js');
      const gwWindow = window as GatewayWindow;
      if (!loaded || typeof gwWindow.Razorpay !== 'function') {
        throw new Error('Unable to load Razorpay Checkout SDK.');
      }

      await new Promise<void>((resolve, reject) => {
        if (!gwWindow.Razorpay || !checkoutData.id) {
          reject(new Error('Razorpay Checkout unavailable.'));
          return;
        }
        const instance = new gwWindow.Razorpay({
          key: checkoutData.keyId,
          amount: Number(checkoutData.amount || Math.round(payload.invoice.totalAmount * 100)),
          currency: checkoutData.currency || 'INR',
          name: payload.salon?.branchName || 'Salon',
          description: `Invoice ${payload.invoice.invoiceId}`,
          order_id: checkoutData.id,
          prefill: {
            name: payload.invoice.clientName,
            contact: payload.invoice.clientPhone,
            email: payload.invoice.clientEmail || undefined,
          },
          handler: async (paymentResult) => {
            try {
              const verifyRes = await fetch(`/api/salon/public/invoices/${encodedId}/verify${qs}`, {
                method: 'POST',
                headers,
                credentials: 'include',
                body: JSON.stringify({
                  provider: 'razorpay',
                  ...paymentResult,
                }),
              });
              const verifyData = (await verifyRes.json().catch(() => ({}))) as PublicVerifyResponse;
              if (!verifyRes.ok || !verifyData.verified) {
                reject(new Error(verifyData.error || 'Razorpay payment verification failed.'));
                return;
              }
              if (verifyData.invoice) {
                setPayload((prev) => (prev ? { ...prev, invoice: verifyData.invoice as SalonInvoice } : prev));
              } else {
                await refreshInvoiceStatus();
              }
              if (Array.isArray(verifyData.enrolledPackages)) {
                setEnrolledPackages(verifyData.enrolledPackages);
              }
              setGatewayStatusMsg('Payment verified! Digital receipt updated.');
              resolve();
            } catch (verifyErr) {
              reject(verifyErr instanceof Error ? verifyErr : new Error('Payment verification failed.'));
            }
          },
          modal: {
            ondismiss: () => resolve(),
          },
        });
        instance.open();
      });
    } catch (err) {
      setCaptureError(err instanceof Error ? err.message : 'Unable to initiate online payment.');
    } finally {
      setCapturing(false);
    }
  };

  const isPaid = payload?.invoice?.status === 'paid';
  const isRefunded = payload?.invoice?.status === 'refunded';
  const hasPackages = Boolean(
    payload?.invoice?.lineItems?.some((li) => li.itemType === 'package')
  );

  return (
    <div className="public-scroll-page min-h-[100dvh] bg-[#f0f2f5] text-slate-900 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[calc(max(2rem,env(safe-area-inset-bottom))+var(--keyboard-inset,0px))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:py-8 sm:px-4 font-sans">
      <div className="max-w-4xl mx-auto space-y-5">
        {/* Top Brand Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-teal-700">
              {payload?.salon?.branchName || 'Salon Online Billing'}
            </p>
            <h1 className="text-lg font-bold tracking-tight text-slate-950">
              {isPaid ? 'Digital Tax Invoice & Receipt' : 'Online Invoice & Payment'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 max-w-full">
            {payload?.invoice && (
              <button
                type="button"
                onClick={() => printSalonTaxInvoice(payload.invoice, payload.salon, 'a4')}
                className="tahoe-touch-target relative min-h-[44px] sm:min-h-0 h-11 sm:h-9 px-3.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/90 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 shadow-2xs transition cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / PDF</span>
              </button>
            )}
            <span className="min-h-[36px] sm:h-9 px-3 rounded-xl bg-white border border-slate-200/90 text-[11.5px] font-semibold text-emerald-700 inline-flex items-center gap-1.5 shadow-2xs">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Verified Invoice</span>
            </span>
          </div>
        </div>

        {!invoiceId ? (
          <div className="p-5 rounded-2xl bg-white border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5 shadow-2xs">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>Missing invoice identifier in payment link.</span>
          </div>
        ) : loading ? (
          <div className="py-20 rounded-2xl bg-white border border-slate-200/90 shadow-2xs flex flex-col items-center justify-center gap-2.5 text-slate-500 text-sm">
            <RefreshCw className="w-5 h-5 animate-spin text-teal-600" />
            <span>Loading invoice details</span>
          </div>
        ) : loadError || !payload ? (
          <div className="p-5 rounded-2xl bg-white border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5 shadow-2xs">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{loadError || 'Invoice not found.'}</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Full Professional Tax Invoice Document */}
            <div className="lg:col-span-7">
              <SalonTaxInvoiceDocument invoice={payload.invoice} salonMeta={payload.salon} />
            </div>

            {/* Online Payment / Confirmation Column */}
            <div className="lg:col-span-5 space-y-4">
              {isPaid ? (
                <div className="p-5 rounded-2xl bg-white border border-emerald-200/90 shadow-2xs space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-600 flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm font-bold text-slate-950">Payment Confirmed</h2>
                      <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                        Invoice <strong className="tabular-nums">{payload.invoice.invoiceId}</strong> for{' '}
                        <strong className="tabular-nums">
                          {formatInrCurrency(payload.invoice.totalAmount)}
                        </strong>{' '}
                        has been settled in full.
                      </p>
                      {payload.invoice.paymentReference && (
                        <p className="text-[11px] text-slate-500 tabular-nums mt-1">
                          Reference: {payload.invoice.paymentReference}
                        </p>
                      )}
                    </div>
                  </div>

                  {(enrolledPackages.length > 0 || hasPackages) && (
                    <div className="p-3.5 rounded-xl bg-teal-50/70 border border-teal-200/80 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-teal-800">
                        <Gift className="w-4 h-4 text-teal-600 shrink-0" />
                        <span>Prepaid Package Active</span>
                      </div>
                      {enrolledPackages.length > 0 ? (
                        <ul className="space-y-1 text-[11.5px] text-teal-900">
                          {enrolledPackages.map((pkg, idx) => (
                            <li key={idx} className="tabular-nums">
                              {pkg.name} · {pkg.totalSessions} sessions credited
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-[11.5px] text-teal-800">
                          Your prepaid package pass is active on your client profile for upcoming salon visits.
                        </p>
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => printSalonTaxInvoice(payload.invoice, payload.salon, 'a4')}
                    className="tahoe-touch-target relative min-h-[44px] w-full py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-2xs transition cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Download / Print Tax Invoice</span>
                  </button>
                </div>
              ) : isRefunded ? (
                <div className="p-5 rounded-2xl bg-white border border-rose-200 shadow-2xs text-xs text-rose-800 space-y-1">
                  <div className="font-bold text-sm">Invoice Refunded / Voided</div>
                  <p>This invoice has been voided by the salon and requires no further payment.</p>
                </div>
              ) : (
                <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/90 shadow-2xs space-y-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-slate-100">
                    <div className="min-w-0 flex-1">
                      <h2 className="text-sm font-bold text-slate-950">Complete Payment Online</h2>
                      <p className="text-[11.5px] text-slate-500 mt-0.5">
                        {hasPackages
                          ? 'Pay now to activate your prepaid package pass instantly'
                          : 'Settle your salon invoice securely online'}
                      </p>
                    </div>
                    <span className="text-lg font-extrabold text-teal-700 tabular-nums shrink-0">
                      {formatInrCurrency(payload.invoice.totalAmount)}
                    </span>
                  </div>

                  {/* Mode Selector */}
                  <div className="grid grid-cols-1 min-[340px]:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedMode('upi')}
                      className={`tahoe-touch-target relative min-h-[44px] py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                        selectedMode === 'upi'
                          ? 'bg-teal-50 border-teal-600 text-teal-800'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      <span>UPI / QR</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedMode('card')}
                      className={`tahoe-touch-target relative min-h-[44px] py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                        selectedMode === 'card'
                          ? 'bg-teal-50 border-teal-600 text-teal-800'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>Card / Online</span>
                    </button>
                  </div>

                  {selectedMode === 'upi' && upiUri && (
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col items-center text-center space-y-2.5">
                      <div className="p-2.5 bg-white rounded-xl border border-slate-200 max-w-full flex items-center justify-center">
                        <SalonQrSvg
                          value={upiUri}
                          size={136}
                          className="w-[min(136px,45vw)] h-auto aspect-square"
                          ariaLabel="UPI Payment QR Code"
                        />
                      </div>
                      <div className="space-y-1 min-w-0 max-w-full">
                        <div className="text-xs font-semibold text-slate-900">
                          Scan with GPay, PhonePe, Paytm or BHIM
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums break-all">
                          UPI ID: <strong className="text-slate-800">{payload.salon.upiVpa}</strong>
                        </div>
                      </div>
                      {upiUri && (
                        <a
                          href={upiUri}
                          className="tahoe-touch-target relative min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 sm:py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition"
                        >
                          <span>Open UPI App</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  )}

                  {selectedMode === 'upi' && !upiUri && (
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 text-center space-y-2">
                      <p className="text-xs font-semibold text-slate-800">
                        Direct UPI VPA is not configured for this branch
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Switch to Card / Online above to pay via gateway checkout, or settle at the salon desk.
                      </p>
                    </div>
                  )}

                  {selectedMode === 'card' && (
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
                      <div className="space-y-1">
                        <p className="text-xs font-semibold text-slate-900">
                          Online Card, Netbanking &amp; Wallet Checkout
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Choose a verified payment gateway to initiate a secure live order for{' '}
                          {formatInrCurrency(payload.invoice.totalAmount)}.
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedGateway('cashfree')}
                          className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                            selectedGateway === 'cashfree'
                              ? 'bg-teal-50 border-teal-600 text-teal-800'
                              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          Cashfree
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedGateway('razorpay')}
                          className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                            selectedGateway === 'razorpay'
                              ? 'bg-teal-50 border-teal-600 text-teal-800'
                              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          Razorpay
                        </button>
                      </div>
                      {externalPaymentUrl && (
                        <a
                          href={externalPaymentUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full min-h-[38px] px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
                        >
                          <span>Open Branch Payment Link</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      <button
                        type="button"
                        disabled={capturing}
                        onClick={() => void handleInitiateGatewayPayment(selectedGateway)}
                        className="tahoe-touch-target relative min-h-[44px] w-full py-3 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-bold shadow-2xs transition flex items-center justify-center gap-2 cursor-pointer"
                      >
                        {capturing ? (
                          <>
                            <RefreshCw className="w-4 h-4 animate-spin" />
                            <span>Initiating {selectedGateway === 'cashfree' ? 'Cashfree' : 'Razorpay'} Order</span>
                          </>
                        ) : (
                          <>
                            <CreditCard className="w-4 h-4" />
                            <span>
                              Pay {formatInrCurrency(payload.invoice.totalAmount)} via{' '}
                              {selectedGateway === 'cashfree' ? 'Cashfree' : 'Razorpay'}
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {gatewayStatusMsg && (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs">
                      {gatewayStatusMsg}
                    </div>
                  )}

                  {captureError && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                      {captureError}
                    </div>
                  )}

                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600 flex items-center justify-between gap-2">
                    <span className="min-w-0">
                      Complete payment via UPI QR or online gateway; tap refresh once settled.
                    </span>
                    <button
                      type="button"
                      onClick={() => setRefreshTick((t) => t + 1)}
                      className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 font-semibold hover:bg-slate-100 transition cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Refresh</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function PublicSalonPayPage() {
  return (
    <Suspense
      fallback={
        <div className="public-scroll-page min-h-[100dvh] flex items-center justify-center bg-[#f0f2f5] pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] text-slate-500 text-sm">
          Loading invoice portal
        </div>
      }
    >
      <PublicSalonPayContent />
    </Suspense>
  );
}
