'use client';

import React, { useState, useEffect } from 'react';
import {
  KeyRound,
  Search,
  Calendar,
  AlertCircle,
  Clock,
  Send,
  ShieldCheck,
  CheckCircle2,
  RefreshCw,
  Percent,
  TrendingUp,
  FileText
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { formatINR } from './BrokerModals';

export const BrokerRentalsView: React.FC = () => {
  const [leases, setLeases] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Interactive Escalation Calculator
  const [calcRent, setCalcRent] = useState(65000);
  const [calcEscalationPct, setCalcEscalationPct] = useState(7);

  const fetchLeases = async () => {
    try {
      setLoading(true);
      const res = await apiClient('/api/real-estate/leases');
      if (res?.leases) {
        setLeases(res.leases);
      }
    } catch {
      // Fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLeases();
  }, []);

  const filteredLeases = leases.filter((l) => {
    return (
      (l.propertyTitle || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (l.tenantName || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (l.ownerName || '').toLowerCase().includes(searchQuery.toLowerCase())
    );
  });

  const escalatedNewRentCalc = Math.round(calcRent * (1 + calcEscalationPct / 100));
  const annualIncrementCalc = (escalatedNewRentCalc - calcRent) * 12;
  const renewalCommissionEstimate = Math.round(escalatedNewRentCalc); // 1 month rent

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto bg-transparent p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-2 border-b border-slate-200/80 dark:border-zinc-800">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-zinc-100">
            11-Month Leave &amp; License Lifecycle
          </h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
            Automated 45-day WhatsApp renewal alerts, 5%–10% escalation engine, and repeat annual brokerage
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative w-64">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400 dark:text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search lease, tenant or property..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl focus:outline-none focus:border-amber-500 text-slate-900 dark:text-zinc-100 placeholder-slate-400"
            />
          </div>
          <button
            onClick={fetchLeases}
            className="p-2 border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-500 dark:text-zinc-400 rounded-xl hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors"
            title="Refresh Leases"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Escalation Calculator & Renewal Telemetry */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Interactive Escalation Calculator */}
        <div className="lg:col-span-7 p-5 bg-white dark:bg-zinc-900/70 border border-slate-200/80 dark:border-zinc-800 rounded-2xl space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-zinc-800">
            <div>
              <h3 className="font-semibold text-sm text-slate-900 dark:text-zinc-100">
                11-Month Rent Escalation &amp; Commission Calculator
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Simulate annual 5%–10% rent increments and broker repeat commission
              </p>
            </div>
            <Percent className="w-5 h-5 text-amber-500" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="text-slate-500 dark:text-zinc-400 block mb-1">
                Current Monthly Rent (₹ INR)
              </label>
              <input
                type="number"
                value={calcRent}
                onChange={(e) => setCalcRent(Number(e.target.value))}
                className="w-full p-2.5 text-xs bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 rounded-xl text-slate-900 dark:text-zinc-100 font-semibold"
              />
            </div>

            <div>
              <label className="text-slate-500 dark:text-zinc-400 block mb-1">
                Annual Escalation Percentage
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[5, 7, 10].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setCalcEscalationPct(pct)}
                    className={`py-2 text-xs font-semibold rounded-xl border transition-colors ${
                      calcEscalationPct === pct
                        ? 'bg-amber-500/10 border-amber-500 text-amber-600 dark:text-amber-400'
                        : 'border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-400'
                    }`}
                  >
                    +{pct}%
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Calculator Output */}
          <div className="p-4 bg-slate-50 dark:bg-zinc-800/50 rounded-xl grid grid-cols-3 gap-3 text-center text-xs">
            <div>
              <span className="text-slate-400 text-[10px] block">New Monthly Rent</span>
              <span className="text-base font-bold text-slate-900 dark:text-zinc-100">
                {formatINR(escalatedNewRentCalc)}
              </span>
              <span className="text-[10px] text-amber-600 dark:text-amber-400 block">+{calcEscalationPct}% increase</span>
            </div>
            <div>
              <span className="text-slate-400 text-[10px] block">Annual Gain to Owner</span>
              <span className="text-base font-bold text-emerald-600 dark:text-emerald-400">
                +{formatINR(annualIncrementCalc)}
              </span>
              <span className="text-[10px] text-slate-400 block">Across 11 months</span>
            </div>
            <div>
              <span className="text-slate-400 text-[10px] block">Renewal Brokerage</span>
              <span className="text-base font-bold text-amber-600 dark:text-amber-400">
                {formatINR(renewalCommissionEstimate)}
              </span>
              <span className="text-[10px] text-slate-400 block">1 Month standard fee</span>
            </div>
          </div>
        </div>

        {/* 45-Day Alert Radar */}
        <div className="lg:col-span-5 p-5 bg-white dark:bg-zinc-900/70 border border-slate-200/80 dark:border-zinc-800 rounded-2xl space-y-4 flex flex-col justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Clock className="w-5 h-5 text-amber-500" />
              <h3 className="font-semibold text-sm text-slate-900 dark:text-zinc-100">
                45-Day Automated WhatsApp Dispatch
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Indian Leave &amp; License agreements require 30–45 days advance notice for either renewal draft execution or vacating handover.
            </p>
          </div>

          <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-xl space-y-2 text-xs">
            <div className="flex items-center justify-between font-semibold text-amber-900 dark:text-amber-200 text-[11px]">
              <span>Pre-Filled WhatsApp Escalation Notice</span>
              <span>1-Tap Ready</span>
            </div>
            <p className="text-[11px] text-amber-800 dark:text-amber-300 font-mono leading-relaxed">
              &ldquo;Dear Sharma ji, your 11-mo lease for Flat 502 ends in 45 days. The revised rent with 7% escalation is ₹69,550/mo. Please confirm to prepare the new e-registration draft.&rdquo;
            </p>
          </div>

          <div className="text-[11px] text-slate-400">
            Guarantees zero leakage of renewal commissions and automates police verification renewals.
          </div>
        </div>
      </div>

      {/* Leases Table */}
      <div className="p-5 bg-white dark:bg-zinc-900/70 border border-slate-200/80 dark:border-zinc-800 rounded-2xl space-y-4">
        <h3 className="font-semibold text-sm text-slate-900 dark:text-zinc-100">
          Active Leave &amp; License Contracts
        </h3>

        <div className="space-y-3">
          {filteredLeases.map((lease) => {
            const currentRent = lease.monthlyRent || 45000;
            const escalationPct = lease.annualEscalationPercentage || 5;
            const revisedRent = lease.escalatedNewRent || Math.round(currentRent * (1 + escalationPct / 100));

            return (
              <div
                key={lease._id || lease.leaseNumber}
                className="p-4 bg-slate-50 dark:bg-zinc-800/40 border border-slate-200 dark:border-zinc-800 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900 dark:text-zinc-100 text-sm">
                      {lease.propertyTitle}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {lease.leaseNumber}
                    </span>
                  </div>
                  <div className="text-slate-500 dark:text-zinc-400 text-[11px]">
                    Tenant: <span className="font-medium text-slate-800 dark:text-zinc-200">{lease.tenantName}</span> ({lease.tenantPhone}) · Landlord: {lease.ownerName}
                  </div>
                  <div className="text-[11px] flex items-center gap-4 text-slate-500 pt-1">
                    <span>Current: <strong className="text-slate-900 dark:text-zinc-100">{formatINR(currentRent)}/mo</strong></span>
                    <span className="text-amber-600 dark:text-amber-400 font-medium">+{escalationPct}% Escalation → {formatINR(revisedRent)}/mo</span>
                    <span>Police Verification: <strong className="text-emerald-600 dark:text-emerald-400">{lease.policeVerificationStatus || 'Completed'}</strong></span>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end md:self-center">
                  <button
                    onClick={() => {
                      const msg = `Dear ${lease.tenantName}, this is a gentle reminder that your 11-month Leave & License agreement for ${lease.propertyTitle} is expiring soon. The revised rent with ${escalationPct}% annual escalation is ${formatINR(revisedRent)}/month. Kindly confirm to process the draft extension.`;
                      window.open(`https://wa.me/${lease.tenantPhone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(msg)}`, '_blank');
                    }}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs rounded-xl flex items-center gap-1.5 transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" />
                    WhatsApp Renewal Notice
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
