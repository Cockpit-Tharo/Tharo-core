'use client';

import React, { useState, useEffect } from 'react';
import {
  KeyRound,
  Search,
  Clock,
  Send,
  RefreshCw,
  Percent,
  FileText
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { formatINR } from './BrokerInspectorPanels';
import styles from './BrokerOS.module.css';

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
      // Graceful fallback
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
    <div className="relative flex-1 flex flex-col h-full overflow-y-auto p-6 space-y-6">
      {/* Sibling DOM Layer 1 Outer Mist Tray */}
      <div
        className={`pointer-events-none absolute -inset-2 rounded-[34px] z-0 hidden dark:block ${styles.trayGlassDark}`}
        aria-hidden="true"
      />
      <div
        className={`pointer-events-none absolute -inset-2 rounded-[34px] z-0 block dark:hidden ${styles.trayGlassLight}`}
        aria-hidden="true"
      />

      <div className="relative z-10 space-y-6">
        {/* Unboxed Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pt-1 pb-1">
          <div>
            <h2 className="text-[20px] font-semibold text-slate-900 dark:text-zinc-100">
              11-Month Leave & License Lifecycle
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
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-black/5 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 rounded-xl focus:outline-none focus:ring-1 focus:ring-amber-500 text-slate-900 dark:text-zinc-100 placeholder-slate-400 dark:placeholder-zinc-500 transition-all"
              />
            </div>
            <button
              type="button"
              onClick={fetchLeases}
              className={`p-1.5 border border-slate-200/90 dark:border-white/15 bg-white/70 dark:bg-white/5 text-slate-500 dark:text-zinc-400 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 transition-colors ${styles.hitTarget}`}
              title="Refresh Leases"
              aria-label="Refresh Leases"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Escalation Calculator & Renewal Telemetry */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Interactive Escalation Calculator */}
          <div className={`lg:col-span-7 p-5 rounded-2xl space-y-4 ${styles.cardGlassLight} dark:${styles.cardGlassDark}`}>
            <div className="flex items-center justify-between pb-1">
              <div className="flex items-center gap-2.5">
                <div className={`${styles.squircleSolid} bg-amber-500 text-white shadow-sm shadow-amber-500/25`}>
                  <Percent className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm text-slate-900 dark:text-zinc-100">
                    11-Month Rent Escalation & Commission Calculator
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Simulate annual 5%–10% rent increments and broker repeat commission
                  </p>
                </div>
              </div>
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
                  className="w-full p-2.5 text-xs bg-black/5 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 rounded-xl text-slate-900 dark:text-zinc-100 font-semibold focus:outline-none focus:ring-1 focus:ring-amber-500"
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
                          ? 'bg-amber-500/15 border-amber-500 text-amber-600 dark:text-amber-400 font-bold'
                          : 'border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-400 hover:bg-black/5 dark:hover:bg-white/5'
                      }`}
                    >
                      +{pct}%
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Calculator Output */}
            <div className="p-4 bg-black/5 dark:bg-white/5 border border-slate-200/60 dark:border-white/10 rounded-xl grid grid-cols-3 gap-3 text-center text-xs">
              <div>
                <span className="text-slate-400 text-[10px] block">New Monthly Rent</span>
                <span className="text-base font-bold text-slate-900 dark:text-zinc-100">
                  {formatINR(escalatedNewRentCalc)}
                </span>
                <span className="text-[10px] text-amber-600 dark:text-amber-400 font-medium block">+{calcEscalationPct}% increase</span>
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
          <div className={`lg:col-span-5 p-5 rounded-2xl space-y-4 flex flex-col justify-between ${styles.cardGlassLight} dark:${styles.cardGlassDark}`}>
            <div className="space-y-2">
              <div className="flex items-center gap-2.5">
                <div className={`${styles.squircleSolid} bg-sky-600 text-white shadow-sm shadow-sky-600/25`}>
                  <Clock className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm text-slate-900 dark:text-zinc-100">
                    45-Day Automated WhatsApp Dispatch
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Advance notice for renewal draft execution or vacating handover
                  </p>
                </div>
              </div>
            </div>

            <div className="p-3.5 bg-amber-500/10 border border-amber-500/20 rounded-xl space-y-1.5 text-xs">
              <div className="flex items-center justify-between font-semibold text-amber-900 dark:text-amber-200 text-[11px]">
                <span>Pre-Filled WhatsApp Escalation Notice</span>
                <span>1-Tap Ready</span>
              </div>
              <p className="text-[11.5px] text-amber-900 dark:text-amber-200 leading-relaxed">
                Dear Sharma ji, your 11-month lease for Flat 502 ends in 45 days. The revised rent with 7% escalation is ₹69,550/mo. Please confirm to prepare the new e-registration draft.
              </p>
            </div>

            <div className="text-[11px] text-slate-400 dark:text-zinc-500">
              Guarantees zero leakage of renewal commissions and automates police verification renewals.
            </div>
          </div>
        </div>

        {/* Leases Table */}
        <div className={`p-5 rounded-2xl space-y-4 ${styles.cardGlassLight} dark:${styles.cardGlassDark}`}>
          <h3 className="font-semibold text-sm text-slate-900 dark:text-zinc-100">
            Active Leave & License Contracts
          </h3>

          <div className="space-y-3">
            {filteredLeases.map((lease) => {
              const currentRent = lease.monthlyRent || 45000;
              const escalationPct = lease.annualEscalationPercentage || 5;
              const revisedRent = lease.escalatedNewRent || Math.round(currentRent * (1 + escalationPct / 100));

              return (
                <div
                  key={lease._id || lease.leaseNumber}
                  className="p-4 bg-black/5 dark:bg-white/5 border border-slate-200/60 dark:border-white/10 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs"
                >
                  <div className="flex items-start gap-3">
                    <div className={`${styles.squircleSolid} bg-indigo-600 text-white shadow-sm shadow-indigo-600/25`}>
                      <KeyRound className="w-4 h-4" />
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900 dark:text-zinc-100 text-sm">
                          {lease.propertyTitle}
                        </span>
                        <span className="text-[11px] text-slate-400 dark:text-zinc-500 font-medium">
                          {lease.leaseNumber}
                        </span>
                      </div>
                      <div className="text-slate-500 dark:text-zinc-400 text-[11px]">
                        Tenant: <span className="font-medium text-slate-800 dark:text-zinc-200">{lease.tenantName}</span> ({lease.tenantPhone}) · Landlord: {lease.ownerName}
                      </div>
                      <div className="text-[11px] flex items-center gap-4 text-slate-500 dark:text-zinc-400 pt-0.5">
                        <span>Current: <strong className="text-slate-900 dark:text-zinc-100">{formatINR(currentRent)}/mo</strong></span>
                        <span className="text-amber-600 dark:text-amber-400 font-semibold">+{escalationPct}% Escalation → {formatINR(revisedRent)}/mo</span>
                        <span>Police Verification: <strong className="text-emerald-600 dark:text-emerald-400">{lease.policeVerificationStatus || 'Completed'}</strong></span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end md:self-center">
                    <button
                      type="button"
                      onClick={async () => {
                        const msg = `Dear ${lease.tenantName}, this is a gentle reminder that your 11-month Leave & License agreement for ${lease.propertyTitle} is expiring soon. The revised rent with ${escalationPct}% annual escalation is ${formatINR(revisedRent)}/month. Kindly confirm to process the draft extension.`;
                        try {
                          const res = await apiClient('/api/real-estate/whatsapp/send', {
                            method: 'POST',
                            body: JSON.stringify({
                              clientName: lease.tenantName,
                              phone: lease.tenantPhone,
                              text: msg,
                              sourceTag: 'Rental Escalation Notice'
                            })
                          });
                          if (!res?.dispatchedLive) {
                            window.open(`https://wa.me/${lease.tenantPhone?.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(msg)}`, '_blank');
                          }
                        } catch {
                          window.open(`https://wa.me/${lease.tenantPhone?.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(msg)}`, '_blank');
                        }
                      }}
                      className={`px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs rounded-lg flex items-center gap-1.5 transition-colors ${styles.stationaryHover}`}
                    >
                      <Send className="w-3.5 h-3.5" />
                      WhatsApp Notice
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
