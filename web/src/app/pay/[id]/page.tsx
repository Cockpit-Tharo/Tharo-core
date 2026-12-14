'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Smartphone
} from 'lucide-react';
import { generateQrMatrix, generateUpiUri } from '@/lib/qrCode';
import { normalizeFrontendVertical, resolveVerticalFromHostname } from '@/lib/verticalHostConfig';

interface PublicInvoiceLineItem {
  description: string;
  quantity: number;
  netAmount: number;
}

interface PublicInvoiceSummary {
  _id: string;
  invoiceNumber: string;
  patientName: string;
  doctorName: string;
  date: string;
  lineItems: PublicInvoiceLineItem[];
  grandTotal: number;
  paidAmount: number;
  pendingDue: number;
  status: string;
}

interface PublicInvoicePayload {
  clinicName: string;
  branchName: string;
  clinicPhone?: string;
  upiVpa: string;
  payableAmount: number;
  installmentIndex?: number;
  installment?: {
    title?: string;
    amount: number;
    status: string;
  } | null;
  invoice: PublicInvoiceSummary;
}

function PublicPayContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const invoiceId = params?.id ? String(params.id) : '';
  const installmentIndexParam = searchParams.get('installmentIndex');
  const tokenParam = searchParams.get('token') || '';
  const verticalParam = searchParams.get('vertical');

  const [fetchedKey, setFetchedKey] = useState<string | null>(null);
  const [payload, setPayload] = useState<PublicInvoicePayload | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [receiptPdfUrl, setReceiptPdfUrl] = useState<string | null>(null);

  const requestKey = `${invoiceId}:${installmentIndexParam || ''}:${tokenParam}`;
  const loading = Boolean(invoiceId) && fetchedKey !== requestKey;

  useEffect(() => {
    if (!invoiceId) return;
    let active = true;
    const isSalonHost =
      normalizeFrontendVertical(verticalParam) === 'salon' ||
      (typeof window !== 'undefined' &&
        resolveVerticalFromHostname(window.location.hostname) === 'salon');
    if (isSalonHost) {
      const searchSuffix = typeof window !== 'undefined' ? window.location.search : '';
      router.replace(`/pay/salon/${encodeURIComponent(invoiceId)}${searchSuffix}`);
      return;
    }

    const qsParams = new URLSearchParams();
    if (installmentIndexParam !== null) qsParams.set('installmentIndex', installmentIndexParam);
    if (tokenParam) qsParams.set('token', tokenParam);
    const qs = qsParams.toString() ? `?${qsParams.toString()}` : '';
    fetch(`/api/dental/public/invoices/${encodeURIComponent(invoiceId)}${qs}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!active) return;
        if (!res.ok || !data?.invoice) {
          if (res.status === 404) {
            const salonRes = await fetch(
              `/api/salon/public/invoices/${encodeURIComponent(invoiceId)}${qs}`
            ).catch(() => null);
            if (salonRes && salonRes.ok) {
              const searchSuffix = typeof window !== 'undefined' ? window.location.search : '';
              router.replace(`/pay/salon/${encodeURIComponent(invoiceId)}${searchSuffix}`);
              return;
            }
          }
          setLoadError(data?.error || 'Invoice payment link could not be loaded.');
          setPayload(null);
        } else {
          setPayload(data as PublicInvoicePayload);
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
  }, [invoiceId, installmentIndexParam, tokenParam, requestKey, verticalParam, router]);

  const upiUri = useMemo(() => {
    if (!payload || !payload.upiVpa || payload.payableAmount <= 0) return '';
    return generateUpiUri({
      pa: payload.upiVpa,
      pn: payload.clinicName,
      am: payload.payableAmount,
      tn: `${payload.invoice.invoiceNumber} - ${payload.invoice.patientName}`
    });
  }, [payload]);

  const qrMatrix = useMemo(() => (upiUri ? generateQrMatrix(upiUri) : []), [upiUri]);

  const handleInstantConfirm = async () => {
    if (!payload) return;
    setCapturing(true);
    setCaptureError(null);
    try {
      const qs = tokenParam ? `?token=${encodeURIComponent(tokenParam)}` : '';
      const res = await fetch(`/api/dental/public/invoices/${encodeURIComponent(payload.invoice._id)}/capture${qs}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(installmentIndexParam !== null ? { installmentIndex: Number(installmentIndexParam) } : {}),
          ...(tokenParam ? { token: tokenParam } : {}),
          amount: payload.payableAmount,
          mode: 'upi'
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.invoice) {
        throw new Error(data?.error || 'Payment confirmation failed.');
      }
      if (data.pdfUrl) setReceiptPdfUrl(String(data.pdfUrl));
      setPayload((prev) =>
        prev
          ? {
              ...prev,
              payableAmount: data.invoice.pendingDue,
              installment: prev.installment ? { ...prev.installment, status: 'paid' } : prev.installment,
              invoice: {
                ...prev.invoice,
                paidAmount: data.invoice.paidAmount,
                pendingDue: data.invoice.pendingDue,
                status: data.invoice.status
              }
            }
          : prev
      );
    } catch (err) {
      setCaptureError(err instanceof Error ? err.message : 'Unable to confirm payment.');
    } finally {
      setCapturing(false);
    }
  };

  const isSettled = Boolean(
    payload &&
      (payload.invoice.pendingDue <= 0 ||
        (payload.installment && payload.installment.status === 'paid'))
  );

  return (
    <div className="min-h-screen bg-[#f5f6f8] text-slate-900 py-8 px-4 flex flex-col items-center justify-center font-sans">
      <div className="w-full max-w-lg bg-white rounded-3xl border border-slate-200/90 shadow-xl overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200/80 bg-slate-50/70 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-teal-600 text-white flex items-center justify-center shrink-0">
              <Receipt className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-teal-700 truncate">
                {payload?.clinicName || 'Dental Clinic Billing'}
              </p>
              <h1 className="text-base font-bold text-slate-900 truncate">Patient Payment Portal</h1>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200/80 text-[11px] font-semibold text-emerald-700 shrink-0">
            <ShieldCheck className="w-3.5 h-3.5" />
            Secure Link
          </span>
        </div>

        <div className="p-6 space-y-5">
          {!invoiceId ? (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>Missing invoice identifier in payment link.</span>
            </div>
          ) : loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-500 text-sm">
              <RefreshCw className="w-5 h-5 animate-spin text-teal-600" />
              <span>Loading invoice balance...</span>
            </div>
          ) : loadError || !payload ? (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{loadError || 'Invoice not found.'}</span>
            </div>
          ) : (
            <>
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-bold text-slate-700">{payload.invoice.invoiceNumber}</span>
                  <span className="text-slate-500">
                    {new Date(payload.invoice.date).toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric'
                    })}
                  </span>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Patient &amp; Treating Doctor</div>
                  <div className="text-sm font-bold text-slate-900">
                    {payload.invoice.patientName} &middot; {payload.invoice.doctorName}
                  </div>
                  {payload.installment?.title && (
                    <div className="text-xs font-semibold text-teal-700 mt-0.5">
                      EMI Milestone: {payload.installment.title}
                    </div>
                  )}
                </div>

                {payload.invoice.lineItems.length > 0 && (
                  <div className="border-t border-slate-200/80 pt-2.5 space-y-1.5 text-xs">
                    {payload.invoice.lineItems.map((li, i) => (
                      <div key={i} className="flex items-center justify-between gap-2 text-slate-700">
                        <span className="truncate">
                          {li.description}
                          {li.quantity > 1 ? ` × ${li.quantity}` : ''}
                        </span>
                        <span className="tabular-nums font-medium shrink-0">
                          ₹{Number(li.netAmount || 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="border-t border-slate-200/80 pt-2.5 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-600">Amount Payable</span>
                  <span className="text-xl font-bold tabular-nums text-slate-900">
                    ₹{Number(payload.payableAmount || 0).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              {isSettled ? (
                <div className="p-4 rounded-2xl bg-emerald-50/90 border border-emerald-200 space-y-2.5">
                  <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    <span>Payment Received &amp; Settled</span>
                  </div>
                  <p className="text-xs text-emerald-700">
                    Invoice {payload.invoice.invoiceNumber} is paid in full (₹
                    {Number(payload.invoice.paidAmount || 0).toLocaleString('en-IN')}).
                  </p>
                  {receiptPdfUrl && (
                    <a
                      href={receiptPdfUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      <span>Download Payment Receipt</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {qrMatrix.length > 0 && (
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row items-center gap-4">
                      <div className="p-2.5 bg-white rounded-2xl border border-slate-200 shrink-0">
                        <svg
                          width="124"
                          height="124"
                          viewBox={`0 0 ${qrMatrix.length} ${qrMatrix.length}`}
                          className="shape-rendering-crispEdges"
                        >
                          {qrMatrix.map((row, rIdx) =>
                            row.map((cell, cIdx) =>
                              cell ? (
                                <rect key={`${rIdx}-${cIdx}`} x={cIdx} y={rIdx} width="1" height="1" fill="#0f172a" />
                              ) : null
                            )
                          )}
                        </svg>
                      </div>
                      <div className="space-y-2 text-xs text-center sm:text-left">
                        <div className="font-semibold text-slate-900 flex items-center justify-center sm:justify-start gap-1.5">
                          <Smartphone className="w-4 h-4 text-teal-600" />
                          <span>Scan with GPay / PhonePe / Paytm</span>
                        </div>
                        <p className="text-slate-500">
                          UPI ID: <span className="font-mono font-semibold text-slate-800">{payload.upiVpa}</span>
                        </p>
                        {upiUri && (
                          <a
                            href={upiUri}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 text-white font-semibold hover:bg-slate-800 transition"
                          >
                            <span>Open UPI App</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  )}

                  {captureError && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                      {captureError}
                    </div>
                  )}

                  {process.env.NODE_ENV !== 'production' ? (
                    <button
                      type="button"
                      onClick={handleInstantConfirm}
                      disabled={capturing}
                      className="w-full py-3 rounded-2xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-sm font-bold shadow-sm transition flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {capturing ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>Recording Settlement...</span>
                        </>
                      ) : (
                        <>
                          <CreditCard className="w-4 h-4" />
                          <span>Confirm ₹{Number(payload.payableAmount || 0).toLocaleString('en-IN')} Payment</span>
                        </>
                      )}
                    </button>
                  ) : (
                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600 text-center">
                      Payments via UPI or gateway link reconcile automatically. Contact the clinic desk if your receipt does not update within a minute.
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function PublicInvoicePayPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#f5f6f8] text-slate-500 text-sm">
          Loading invoice portal...
        </div>
      }
    >
      <PublicPayContent />
    </Suspense>
  );
}
