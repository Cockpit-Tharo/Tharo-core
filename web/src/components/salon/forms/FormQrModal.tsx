'use client';

import React, { useEffect, useRef } from 'react';
import { X, QrCode, Printer, Copy, Check, ExternalLink } from 'lucide-react';
import { SalonFormTemplate } from '@/types/salon';
import { SalonQrSvg } from '../shared/SalonQrSvg';

interface FormQrModalProps {
  template: SalonFormTemplate;
  tenantSlug?: string;
  onClose: () => void;
}

export const FormQrModal: React.FC<FormQrModalProps> = ({
  template,
  tenantSlug,
  onClose,
}) => {
  const [copied, setCopied] = React.useState(false);
  const qrContainerRef = useRef<HTMLDivElement | null>(null);
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const formUrl = `${origin}/forms/fill?template=${encodeURIComponent(template._id)}${tenantSlug ? `&tenant=${encodeURIComponent(tenantSlug)}` : ''}${template.publicToken ? `&token=${encodeURIComponent(template.publicToken)}` : ''}`;

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') {
        document.body.classList.remove('salon-printing');
      }
    };
  }, []);

  const handleCopy = () => {
    navigator.clipboard.writeText(formUrl).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  };

  const handlePrint = () => {
    const svgHtml = qrContainerRef.current?.innerHTML || '';
    const win = window.open('', '_blank', 'width=520,height=680');
    if (!win || !svgHtml) {
      document.body.classList.add('salon-printing');
      const cleanup = () => {
        document.body.classList.remove('salon-printing');
        window.removeEventListener('afterprint', cleanup);
      };
      window.addEventListener('afterprint', cleanup);
      window.requestAnimationFrame(() => {
        window.print();
        window.setTimeout(cleanup, 1500);
      });
      return;
    }
    const safeTitle = template.title.replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const safeCategory = template.category.replace(/</g, '&lt;').replace(/>/g, '&gt;');
    win.document.write(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>QR Tent Card — ${safeTitle}</title>
    <style>
      body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; display:flex; align-items:center; justify-content:center; min-height:100vh; margin:0; background:#fff; }
      .tent { width:340px; border:2px solid #0f766e; border-radius:24px; padding:28px 24px; text-align:center; }
      .qr { display:inline-flex; padding:14px; border:1px solid #cbd5e1; border-radius:16px; margin:16px 0; }
      h1 { font-size:18px; margin:8px 0 6px; color:#0f172a; }
      p { font-size:12.5px; color:#475569; margin:0; line-height:1.45; }
      .badge { display:inline-block; font-size:11px; font-weight:700; color:#0f766e; background:#f0fdfa; border:1px solid #99f6e4; padding:4px 10px; border-radius:999px; }
    </style>
  </head>
  <body>
    <div class="tent">
      <div class="badge">${safeCategory}</div>
      <h1>${safeTitle}</h1>
      <p>Scan with your phone camera to fill &amp; sign horizontally</p>
      <div class="qr">${svgHtml}</div>
      <p style="font-size:11px;color:#64748b;">Takes ~${template.estimatedMinutes || 3} minutes · Paperless Digital Consent</p>
    </div>
    <script>window.onload = () => window.print();</script>
  </body>
</html>`);
    win.document.close();
  };

  return (
    <div className="flex flex-col flex-initial min-h-0 w-full max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-var(--keyboard-inset,0px)-1rem)] lg:max-h-full overflow-hidden overscroll-contain pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] [[data-inspector-mode=sheet]_&]:pl-0 [[data-inspector-mode=sheet]_&]:pr-0">
      <div className="px-4 pt-3 pb-1.5 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
            <QrCode className="w-4 h-4" />
          </div>
          <div className="text-left min-w-0">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
              In-Salon QR Intake
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
              Reception desk &amp; chair mirror scan
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close QR intake modal"
          className="tahoe-touch-target relative w-9 h-9 lg:w-8 lg:h-8 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 flex items-center justify-center hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="px-4 py-1.5 space-y-2 text-center flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
        {/* Single Flat QR Card */}
        <div className="salon-print-sheet p-3.5 rounded-2xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 flex flex-col items-center justify-center gap-2.5">
          <div
            ref={qrContainerRef}
            className="rounded-xl overflow-hidden bg-white inline-flex max-w-full"
          >
            <SalonQrSvg
              value={formUrl}
              size={148}
              className="w-[min(148px,46vw)] h-auto aspect-square block"
            />
          </div>

          <div className="space-y-0.5 px-1">
            <div className="text-xs font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
              {template.title}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">
              Scan with phone camera to fill &amp; sign horizontally
            </div>
          </div>
        </div>

        <a
          href={formUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-1.5 h-7 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
        >
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          <span>Preview Client Phone Form</span>
        </a>
      </div>

      {/* Borderless Footer Actions */}
      <div className="shrink-0 px-4 pt-2 pb-3 sm:pb-4 lg:pb-3 flex items-center gap-2 bg-transparent">
        <button
          type="button"
          onClick={handleCopy}
          className="tahoe-touch-target flex-1 min-h-[44px] lg:min-h-0 lg:h-9 px-3 rounded-xl border border-slate-200/85 dark:border-white/15 bg-white/85 hover:bg-white dark:bg-white/[0.06] dark:hover:bg-white/10 text-xs font-semibold text-slate-700 dark:text-zinc-200 transition inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> : <Copy className="w-3.5 h-3.5 shrink-0" />}
          <span>{copied ? 'Link Copied' : 'Copy Link'}</span>
        </button>

        <button
          type="button"
          onClick={handlePrint}
          className="tahoe-touch-target flex-1 min-h-[44px] lg:min-h-0 lg:h-9 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-xs font-semibold text-white transition inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
        >
          <Printer className="w-3.5 h-3.5 shrink-0" />
          <span>Print Tent Card</span>
        </button>
      </div>
    </div>
  );
};
