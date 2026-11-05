'use client';

import React from 'react';
import {
  X,
  QrCode,
  Printer,
  Copy,
  Check,
  Smartphone,
  Sparkles
} from 'lucide-react';
import { SalonFormTemplate } from '@/types/salon';

interface FormQrModalProps {
  template: SalonFormTemplate;
  onClose: () => void;
}

export const FormQrModal: React.FC<FormQrModalProps> = ({
  template,
  onClose
}) => {
  const [copied, setCopied] = React.useState(false);
  const formUrl = `https://aura-salon.in/forms/scan?template=${template._id}`;

  const handleCopy = () => {
    navigator.clipboard.writeText(formUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-sm overflow-hidden flex flex-col p-5 space-y-4 text-center">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center">
              <QrCode className="w-4 h-4" />
            </div>
            <div className="text-left">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white">In-Salon QR Intake</h3>
              <p className="text-[10px] text-slate-400">Reception desk & chair mirror scan</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* QR Code Container */}
        <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center space-y-3">
          <div className="p-3 bg-white rounded-xl shadow-md border border-slate-200">
            {/* Visual SVG QR Code Matrix */}
            <svg
              className="w-40 h-40"
              viewBox="0 0 100 100"
              fill="currentColor"
              xmlns="http://www.w3.org/2000/svg"
            >
              {/* Corner Position Detection Squares */}
              <rect x="5" y="5" width="26" height="26" fill="#0f172a" rx="2" />
              <rect x="9" y="9" width="18" height="18" fill="#ffffff" rx="1" />
              <rect x="13" y="13" width="10" height="10" fill="#008069" rx="1" />

              <rect x="69" y="5" width="26" height="26" fill="#0f172a" rx="2" />
              <rect x="73" y="9" width="18" height="18" fill="#ffffff" rx="1" />
              <rect x="77" y="13" width="10" height="10" fill="#008069" rx="1" />

              <rect x="5" y="69" width="26" height="26" fill="#0f172a" rx="2" />
              <rect x="9" y="73" width="18" height="18" fill="#ffffff" rx="1" />
              <rect x="13" y="77" width="10" height="10" fill="#008069" rx="1" />

              {/* Data Blocks Matrix */}
              <rect x="36" y="8" width="6" height="6" fill="#0f172a" />
              <rect x="46" y="14" width="6" height="6" fill="#0f172a" />
              <rect x="56" y="8" width="6" height="6" fill="#0f172a" />
              <rect x="38" y="24" width="6" height="6" fill="#008069" />
              <rect x="50" y="24" width="6" height="6" fill="#0f172a" />

              <rect x="8" y="38" width="6" height="6" fill="#0f172a" />
              <rect x="18" y="44" width="6" height="6" fill="#008069" />
              <rect x="28" y="38" width="6" height="6" fill="#0f172a" />

              {/* Center Tharo Salon Emblem */}
              <circle cx="50" cy="50" r="11" fill="#008069" />
              <text
                x="50"
                y="54"
                textAnchor="middle"
                fontSize="11"
                fill="#ffffff"
                fontWeight="bold"
                fontFamily="sans-serif"
              >
                ✂
              </text>

              <rect x="68" y="38" width="6" height="6" fill="#0f172a" />
              <rect x="78" y="48" width="6" height="6" fill="#0f172a" />
              <rect x="88" y="40" width="6" height="6" fill="#008069" />

              <rect x="36" y="68" width="6" height="6" fill="#0f172a" />
              <rect x="48" y="74" width="6" height="6" fill="#008069" />
              <rect x="58" y="68" width="6" height="6" fill="#0f172a" />
              <rect x="40" y="86" width="6" height="6" fill="#0f172a" />
              <rect x="54" y="84" width="6" height="6" fill="#0f172a" />
              <rect x="74" y="72" width="6" height="6" fill="#0f172a" />
              <rect x="84" y="84" width="6" height="6" fill="#008069" />
            </svg>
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

