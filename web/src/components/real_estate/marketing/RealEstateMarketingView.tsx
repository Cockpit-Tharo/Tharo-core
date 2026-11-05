'use client';

import React, { useState } from 'react';
import {
  Sparkles,
  Megaphone,
  Share2,
  TrendingUp,
  DollarSign,
  Users,
  Eye,
  CheckCircle2,
  ExternalLink,
  Target
} from 'lucide-react';

export const RealEstateMarketingView: React.FC = () => {
  const [selectedCampaign, setSelectedCampaign] = useState<string>('c1');

  const CAMPAIGNS = [
    {
      id: 'c1',
      name: 'Skyline Elysium BKC - Launch Campaign',
      channel: 'Meta Ads (Instagram / FB)',
      budget: '₹4,50,000',
      spent: '₹3,20,000',
      leads: 184,
      siteVisits: 38,
      bookings: 4,
      costPerLead: '₹1,739',
      status: 'Active',
      linkedProject: 'Skyline Elysium Towers'
    },
    {
      id: 'c2',
      name: 'The Grand Canal Dubai - Golden Visa HNIs',
      channel: 'Google Search & YouTube',
      budget: 'AED 35,000',
      spent: 'AED 24,500',
      leads: 92,
      siteVisits: 19,
      bookings: 2,
      costPerLead: 'AED 266',
      status: 'Active',
      linkedProject: 'The Grand Canal Residences'
    },
    {
      id: 'c3',
      name: 'Downtown Penthouses Showcase',
      channel: 'PropertyFinder & Bayut Syndication',
      budget: 'AED 18,000',
      spent: 'AED 18,000',
      leads: 46,
      siteVisits: 14,
      bookings: 1,
      costPerLead: 'AED 391',
      status: 'Completed',
      linkedProject: 'Marina Bayfront Penthouse'
    }
  ];

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
      {/* ── HEADER ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            Marketing OS & Advertising-to-Inventory Attribution
          </h2>
          <p className="text-xs text-slate-500">
            Closed-loop CAC tracking, portal syndication feeds, and AI Ad copy generation with RERA disclaimers.
          </p>
        </div>

        <button
          type="button"
          onClick={() => alert('New marketing campaign wizard triggered!')}
          className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition flex items-center gap-1.5 shadow-xs cursor-pointer self-start sm:self-auto"
        >
          <Megaphone className="w-4 h-4" />
          <span>Launch Ad Campaign</span>
        </button>
      </div>

      {/* ── CAMPAIGN CARDS ── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {CAMPAIGNS.map((c) => (
          <div
            key={c.id}
            className="p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] shadow-xs flex flex-col justify-between space-y-3"
          >
            <div>
              <div className="flex items-start justify-between">
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                  {c.channel}
                </span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  c.status === 'Active' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-slate-200 text-slate-700'
                }`}>
                  {c.status}
                </span>
              </div>

              <h3 className="font-bold text-sm text-slate-900 dark:text-white mt-2">
                {c.name}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Target Inventory: <strong>{c.linkedProject}</strong>
              </p>

              <div className="mt-3 grid grid-cols-2 gap-2 text-xs bg-slate-50 dark:bg-slate-900/60 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800">
                <div>
                  <span className="text-slate-400 block text-[10px]">Budget Spent:</span>
                  <strong className="text-slate-900 dark:text-white">{c.spent} / {c.budget}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Cost / Lead:</span>
                  <strong className="text-emerald-600 dark:text-emerald-400">{c.costPerLead}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Verified Leads:</span>
                  <strong className="text-slate-900 dark:text-white">{c.leads} inquiries</strong>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Closed Bookings:</span>
                  <strong className="text-blue-600 dark:text-blue-400">{c.bookings} units</strong>
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs">
              <span className="text-slate-400 text-[11px]">{c.siteVisits} Site Tours Generated</span>
              <span className="font-semibold text-blue-600 dark:text-blue-400 flex items-center gap-1 cursor-pointer">
                <span>Ad Studio</span>
                <ExternalLink className="w-3 h-3" />
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* ── AI AD STUDIO COMPLIANCE CALLOUT ── */}
      <div className="p-5 rounded-2xl bg-gradient-to-r from-blue-900/10 via-indigo-900/10 to-teal-900/10 dark:from-blue-950/40 dark:via-indigo-950/30 dark:to-teal-950/30 border border-blue-200/80 dark:border-blue-800/80 space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-blue-600" />
          <h3 className="font-bold text-sm text-slate-900 dark:text-white">
            Pipo AI Ad Studio — Regulatory Compliance Auto-Insertion
          </h3>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          Every ad creative automatically enforces jurisdictional mandate disclaimers:
          <br />
          • <strong>India RERA:</strong> Mandatory QR code, project registration number (P51800049210), and registered website URL displayed above the fold.
          <br />
          • <strong>Dubai DLD / Trakheesi:</strong> Verified electronic permit number (TRAKHEESI-2024-9102), broker ORN (DLD-ORN-1294), and Escrow account details.
        </p>
      </div>
    </div>
  );
};
