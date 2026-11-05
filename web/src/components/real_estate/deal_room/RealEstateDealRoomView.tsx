'use client';

import React, { useState } from 'react';
import {
  ShieldCheck,
  FileText,
  Download,
  CheckCircle2,
  Lock,
  Building,
  DollarSign,
  Printer,
  Share2
} from 'lucide-react';

export const RealEstateDealRoomView: React.FC = () => {
  const [activeJurisdiction, setActiveJurisdiction] = useState<'AE' | 'IN'>('IN');

  const DUBAI_CONTRACTS = [
    { code: 'FORM A', name: 'Brokerage Mandate & Agency Agreement', desc: 'Authorizes agent to market seller property per DLD Law No. 85.', status: 'Verified' },
    { code: 'FORM B', name: 'Buyer Representation Agreement', desc: 'Formalizes buyer agency terms and commission obligations.', status: 'Verified' },
    { code: 'FORM F', name: 'Unified Sale Contract (MOU)', desc: 'Official Dubai Land Department purchase agreement binding buyer & seller.', status: 'Ready for Signature' },
    { code: 'FORM I', name: 'Inter-Agency Co-Broking Agreement', desc: 'Binds cross-broker commission sharing and escrow instructions.', status: 'Verified' },
    { code: 'EJARI', name: 'Standard Unified Tenancy Agreement', desc: 'Registered tenancy contract with DLD Ejari system barcode.', status: 'Active' }
  ];

  const INDIA_CONTRACTS = [
    { code: 'RERA SCH-A', name: 'Statutory Allotment Letter', desc: 'Non-negotiable allotment letter complying with Section 13(1) of RERA.', status: 'Generated' },
    { code: 'AFS MODEL', name: 'Agreement for Sale (MOFA/RERA)', desc: 'Standard registered agreement with carpet area definitions and payment schedule.', status: 'Ready for Signature' },
    { code: 'GRAS CHALLAN', name: 'Maharashtra Stamp Duty e-Challan', desc: 'Government Receipt Accounting System 6% duty proof with GRN number.', status: 'Verified' },
    { code: 'INDEX II', name: 'Sub-Registrar Index-II Certificate', desc: 'Government verified registration extract proving title deed conveyance.', status: 'Archived' }
  ];

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
      {/* ── HEADER ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            Intelligent Deal Room & Compliance-as-Code
          </h2>
          <p className="text-xs text-slate-500">
            Jurisdiction-specific legal contracts, statutory escrow audits, and automated document generation.
          </p>
        </div>

        <div className="inline-flex rounded-xl p-1 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs">
          <button
            type="button"
            onClick={() => setActiveJurisdiction('IN')}
            className={`px-3 py-1 text-xs font-semibold rounded-lg transition cursor-pointer ${
              activeJurisdiction === 'IN'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            India RERA Pack
          </button>
          <button
            type="button"
            onClick={() => setActiveJurisdiction('AE')}
            className={`px-3 py-1 text-xs font-semibold rounded-lg transition cursor-pointer ${
              activeJurisdiction === 'AE'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Dubai DLD Forms Pack
          </button>
        </div>
      </div>

      {/* ── ESCROW ACCOUNT AUDIT BANNER ── */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span>RERA Statutory Escrow Vault</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-semibold">
                70% Protected
              </span>
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              Escrow Account: <strong>HDFC0000281-992140</strong> (Trustee: HDFC Bank BKC) · Balance: ₹34.80 Cr
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => alert('Escrow audit report downloaded!')}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 text-slate-700 dark:text-slate-300 font-semibold text-xs flex items-center gap-1.5 shadow-2xs cursor-pointer self-start sm:self-auto"
        >
          <Download className="w-4 h-4" />
          <span>Audit Statement</span>
        </button>
      </div>

      {/* ── CONTRACTS LIST ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {(activeJurisdiction === 'AE' ? DUBAI_CONTRACTS : INDIA_CONTRACTS).map((c, idx) => (
          <div
            key={idx}
            className="p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] shadow-xs flex flex-col justify-between space-y-3"
          >
            <div>
              <div className="flex items-start justify-between">
                <span className="text-[10.5px] font-bold px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                  {c.code}
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                  {c.status}
                </span>
              </div>

              <h3 className="font-bold text-sm text-slate-900 dark:text-white mt-2">
                {c.name}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                {c.desc}
              </p>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs">
              <span className="text-emerald-600 font-semibold flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Digitally Sealed</span>
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => alert(`Generated template for ${c.code}`)}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 text-xs font-semibold cursor-pointer"
                >
                  Preview
                </button>
                <button
                  type="button"
                  onClick={() => alert(`Downloading signed copy of ${c.code}`)}
                  className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer shadow-2xs"
                >
                  Download
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
