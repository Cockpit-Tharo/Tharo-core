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
      <div className="px-4 py-3.5 flex items-center justify-between gap-2 shrink-0">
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
          className="tahoe-touch-target relative w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center hover:bg-white/70 dark:hover:bg-white/[0.08] transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-4 space-y-4 text-center overflow-y-auto overscroll-contain scrollbar-none flex-1 min-h-0">
        {/* QR Code Container */}
        <div className="salon-print-sheet p-5 rounded-2xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 flex flex-col items-center justify-center space-y-3">
          <div ref={qrContainerRef} className="p-3 bg-white rounded-xl shadow-md border border-slate-200 max-w-full flex items-center justify-center">
            <SalonQrSvg value={formUrl} size={172} className="w-[min(172px,55vw)] h-auto aspect-square" />
          </div>

          <div className="space-y-1 px-2">
            <div className="text-xs font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
              {template.title}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Scan with phone camera to fill &amp; sign horizontally
            </div>
          </div>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="tahoe-touch-target relative min-h-[40px] sm:min-h-0 flex-1 min-w-[120px] py-2 px-3 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 hover:bg-white dark:bg-white/[0.06] dark:hover:bg-white/[0.1] text-xs font-bold text-slate-700 dark:text-slate-200 transition flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Link Copied' : 'Copy Link'}</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="tahoe-touch-target relative min-h-[40px] sm:min-h-0 flex-1 min-w-[120px] py-2 px-3 rounded-xl bg-[#008069] hover:bg-[#00725c] text-xs font-bold text-white transition flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Tent Card</span>
          </button>
        </div>

        <a
          href={formUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="tahoe-touch-target relative min-h-[40px] sm:min-h-0 w-full py-2 px-3 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/75 hover:bg-white dark:bg-white/[0.04] dark:hover:bg-white/[0.08] text-xs font-semibold text-teal-700 dark:text-teal-400 transition inline-flex items-center justify-center gap-1.5"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          <span>Preview Client Phone Form</span>
        </a>
      </div>
    </div>
  );
};
