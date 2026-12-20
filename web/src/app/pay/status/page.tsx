'use client';

import React, { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, Clock, ArrowLeft, ShieldCheck, AlertCircle } from 'lucide-react';

function CashfreeReturnStatusInner() {
  const searchParams = useSearchParams();
  const orderId = searchParams.get('order_id') || searchParams.get('saasOrderId') || '';
  const linkId = searchParams.get('link_id') || '';
  const rawStatus = (searchParams.get('txStatus') || searchParams.get('order_status') || '').toUpperCase();

  const isFailed = rawStatus === 'FAILED' || rawStatus === 'CANCELLED' || rawStatus === 'USER_DROPPED';
  const isSuccess = !isFailed && (rawStatus === 'SUCCESS' || rawStatus === 'PAID' || Boolean(orderId || linkId));

  return (
    <main className="min-h-screen w-full flex items-center justify-center px-4 py-10 bg-[#f6f7f9] dark:bg-[#0a0a0c] text-[#111827] dark:text-[#f4f5f7]">
      <div className="w-full max-w-[460px] rounded-[24px] border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 shadow-[0_18px_48px_rgba(0,0,0,0.08)] dark:shadow-[0_24px_60px_rgba(0,0,0,0.45)] p-7 space-y-5 text-center">
        <div
          className={`w-12 h-12 mx-auto rounded-2xl flex items-center justify-center ${
            isFailed
              ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-700/50'
              : isSuccess
              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-[#0f766e] dark:text-teal-400 border border-emerald-200 dark:border-teal-700/50'
              : 'bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-zinc-300 border border-slate-200 dark:border-white/[0.1]'
          }`}
        >
          {isFailed ? (
            <AlertCircle className="w-6 h-6" />
          ) : isSuccess ? (
            <CheckCircle2 className="w-6 h-6" />
          ) : (
            <Clock className="w-6 h-6" />
          )}
        </div>

        <div className="space-y-1.5">
          <h1 className="text-[19px] font-semibold tracking-[-0.02em]">
            {isFailed
              ? 'Payment Not Completed'
              : isSuccess
              ? 'Payment Confirmation Received'
              : 'Checking Payment Status'}
          </h1>
          <p className="text-[13px] text-[#5c6670] dark:text-[#9ca3af] leading-relaxed">
            {isFailed
              ? 'Your Cashfree checkout session was cancelled or did not complete. No duplicate charges were recorded.'
              : 'Your receipt and WhatsApp confirmation are updated automatically once verified by Cashfree.'}
          </p>
        </div>

        {(orderId || linkId) && (
          <div className="rounded-xl border border-black/[0.07] dark:border-white/[0.09] bg-[#f8f9fb] dark:bg-white/[0.03] px-3.5 py-2.5 text-left space-y-1 text-[12px] tabular-nums">
            {orderId && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#5c6670] dark:text-[#9ca3af]">Order Reference</span>
                <span className="font-mono font-medium text-[#111827] dark:text-zinc-100 truncate">
                  {orderId}
                </span>
              </div>
            )}
            {linkId && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#5c6670] dark:text-[#9ca3af]">Payment Link ID</span>
                <span className="font-mono font-medium text-[#111827] dark:text-zinc-100 truncate">
                  {linkId}
                </span>
              </div>
            )}
          </div>
        )}

        <div className="pt-1 flex items-center justify-center gap-2.5">
          <Link
            href="/"
            className="h-9 px-4 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-[13px] font-semibold inline-flex items-center gap-1.5 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to Workspace</span>
          </Link>
        </div>

        <div className="pt-2 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center justify-center gap-1.5 text-[11px] text-[#5c6670] dark:text-[#9ca3af]">
          <ShieldCheck className="w-3.5 h-3.5 text-[#0f766e] dark:text-teal-400" />
          <span>Secured by Cashfree Payments &amp; Tharo OS</span>
        </div>
      </div>
    </main>
  );
}

export default function CashfreeReturnStatusPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen w-full flex items-center justify-center bg-[#f6f7f9] dark:bg-[#0a0a0c] text-xs text-slate-500">
          Loading payment confirmation...
        </div>
      }
    >
      <CashfreeReturnStatusInner />
    </Suspense>
  );
}
