'use client';

import React, { useState } from 'react';
import {
  BrainCircuit,
  Sparkles,
  Zap,
  TrendingDown,
  Clock,
  PhoneCall,
  MessageSquare,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';

export const RealEstateIntelligenceView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'recovery' | 'objections' | 'voice'>('recovery');

  const RECOVERY_LEADS = [
    {
      name: 'Dr. Priya Mehta',
      phone: '+91 98200 44102',
      stalledDays: 42,
      lastInterest: '3BHK Sea Facing BKC',
      opportunity: 'New 12th Floor release in Tower B matches exact ₹5.2 Cr budget',
      suggestedAction: 'Send WhatsApp Nudge with Floor Plan & Cost Sheet',
      status: 'Ready to Nudge'
    },
    {
      name: 'Farhan Al-Kassim',
      phone: '+971 50 223 9012',
      stalledDays: 28,
      lastInterest: '2BHK Downtown Dubai Off-plan',
      opportunity: 'Developer announced 1% monthly payment plan waiver',
      suggestedAction: 'Send Golden Visa Eligibility Dossier',
      status: 'Ready to Nudge'
    }
  ];

  const OBJECTIONS = [
    {
      objection: '"The price per sq.ft is too high compared to the nearby project."',
      aiCounter: 'Highlight the 82% carpet efficiency vs competitor 68% super built-up loading, plus inclusion of 2 covered parkings and pre-installed VRV air-conditioning worth ₹1,200/sqft.',
      context: 'Luxury Residential'
    },
    {
      objection: '"I am worried about RERA possession delays given current market conditions."',
      aiCounter: 'Demonstrate that the project is financed via HDFC Construction Finance Escrow, with structural slab completion at 80% ahead of RERA deadline (Q4 2026). Show live Drone progress feed.',
      context: 'Under Construction'
    },
    {
      objection: '"Is the rental yield in Downtown Dubai sufficient for Golden Visa?"',
      aiCounter: 'Explain that gross rental yield is averaging 7.8% net with holiday home permit option through our managed PM desk, generating AED 220,000/year.',
      context: 'Dubai Off-Plan Investment'
    }
  ];

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
      {/* ── HEADER ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            Pipo AI Real Estate Intelligence Layer
          </h2>
          <p className="text-xs text-slate-500">
            Revenue Recovery Engine, Dead-Lead Resurrecting Automation, and Objection Intelligence.
          </p>
        </div>

        <div className="inline-flex rounded-xl p-1 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-2xs">
          <button
            type="button"
            onClick={() => setActiveTab('recovery')}
            className={`px-3 py-1 text-xs font-semibold rounded-lg transition cursor-pointer ${
              activeTab === 'recovery'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Revenue Recovery
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('objections')}
            className={`px-3 py-1 text-xs font-semibold rounded-lg transition cursor-pointer ${
              activeTab === 'objections'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Objection Intelligence
          </button>
        </div>
      </div>

      {/* ── CONTENT SWITCHER ── */}
      {activeTab === 'recovery' && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Zap className="w-5 h-5 text-amber-500 shrink-0" />
              <div>
                <h4 className="font-bold text-xs text-slate-900 dark:text-white">
                  Revenue Recovery Engine: 2 Stalled Opportunities Identified
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Pipo detected high-intent buyers who stalled due to inventory unavailability, now matched with newly opened phase units.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => alert('Batch WhatsApp Recovery Nudges Dispatched!')}
              className="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs shadow-xs cursor-pointer shrink-0"
            >
              Auto-Nudge All
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {RECOVERY_LEADS.map((item, idx) => (
              <div
                key={idx}
                className="p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] shadow-xs space-y-3"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white">{item.name}</h3>
                    <div className="text-xs text-slate-500">{item.phone}</div>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                    Stalled {item.stalledDays} days
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800 text-xs space-y-1.5">
                  <div>
                    <span className="text-slate-400 block text-[10px]">Previous Preference:</span>
                    <strong className="text-slate-700 dark:text-slate-300">{item.lastInterest}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">AI Matching Trigger:</span>
                    <strong className="text-blue-600 dark:text-blue-400">{item.opportunity}</strong>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                  <span className="text-slate-500 text-[11px] truncate max-w-[200px]">
                    {item.suggestedAction}
                  </span>
                  <button
                    type="button"
                    onClick={() => alert(`Nudge sent to ${item.name}!`)}
                    className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs cursor-pointer"
                  >
                    Send Nudge
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'objections' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4">
            {OBJECTIONS.map((obj, idx) => (
              <div
                key={idx}
                className="p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] shadow-xs space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                    {obj.context}
                  </span>
                  <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Tested Closing Script</span>
                  </span>
                </div>

                <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                  Buyer Objection: {obj.objection}
                </h3>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  <strong className="text-blue-600 dark:text-blue-400 block mb-1">
                    Pipo AI Recommended Counter:
                  </strong>
                  {obj.aiCounter}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
