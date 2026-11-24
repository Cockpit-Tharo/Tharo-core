'use client';

import React from 'react';
import {
  X,
  QrCode,
  Printer,
  Copy,
  Check
} from 'lucide-react';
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
  onClose
}) => {
  const [copied, setCopied] = React.useState(false);
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const formUrl = `${origin}/forms/fill?template=${encodeURIComponent(template._id)}${tenantSlug ? `&tenant=${encodeURIComponent(tenantSlug)}` : ''}`;

  const handleCopy = () => {
    navigator.clipboard.writeText(formUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      <div className="px-4 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
            <QrCode className="w-4 h-4" />
          </div>
          <div className="text-left min-w-0">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">In-Salon QR Intake</h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">Reception desk & chair mirror scan</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-4 space-y-4 text-center overflow-y-auto overscroll-contain scrollbar-none flex-1">

        {/* QR Code Container */}
        <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center space-y-3">
          <div className="p-3 bg-white rounded-xl shadow-md border border-slate-200">
            <SalonQrSvg value={formUrl} size={172} />
          </div>

          <div className="space-y-1">
            <div className="text-xs font-bold text-slate-900 dark:text-white truncate max-w-[240px]">
              {template.title}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Scan with phone camera to fill & sign
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="flex-1 py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 transition flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Link Copied' : 'Copy Link'}</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="flex-1 py-2 px-3 rounded-xl bg-[#008069] hover:bg-[#00725c] text-xs font-bold text-white transition flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Tent Card</span>
          </button>
        </div>
      </div>
    </div>
  );
};

