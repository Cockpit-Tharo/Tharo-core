'use client';

import React, { useState, useEffect } from 'react';
import {
  Hammer,
  Search,
  Plus,
  Users,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileText,
  DollarSign,
  Maximize2,
  TrendingUp,
  Percent
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { RealEstateSocietyRedev } from '@/types/realEstate';

export const RealEstateRedevelopmentView: React.FC = () => {
  const [societies, setSocieties] = useState<RealEstateSocietyRedev[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSociety, setSelectedSociety] = useState<RealEstateSocietyRedev | null>(null);

  // Carpet entitlement interactive state
  const [calcExistingCarpet, setCalcExistingCarpet] = useState(700); // sqft
  const [calcEntitlementPct, setCalcEntitlementPct] = useState(35); // %
  const [calcHardshipRate, setCalcHardshipRate] = useState(85); // per sqft / month
  const [calcCorpus, setCalcCorpus] = useState(2500000); // lump sum

  const fetchSocieties = async () => {
    try {
      setLoading(true);
      const res = await apiClient('/api/real-estate/societies');
      if (res?.societies) {
        setSocieties(res.societies);
        if (res.societies.length > 0) setSelectedSociety(res.societies[0]);
      }
    } catch {
      // Fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSocieties();
  }, []);

  const entitledCarpetArea = Math.round(calcExistingCarpet * (1 + calcEntitlementPct / 100));
  const monthlyTransitRent = Math.round(calcExistingCarpet * calcHardshipRate);

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
      {/* ── HEADER ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            Society Redevelopment & Land Acquisition (JDA)
          </h2>
          <p className="text-xs text-slate-500">
            Co-operative society member registers, 79A statutory consent tracking, FSI viability & carpet entitlement.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200/60">
            Maharashtra Sec 79A / Section 14 Compliant
          </span>
        </div>
      </div>

      {/* ── TOP SOCIETY HERO CARD ── */}
      {selectedSociety && (
        <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                  {selectedSociety.societyRegistrationNumber}
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                  {selectedSociety.status}
                </span>
              </div>
              <h3 className="font-bold text-lg text-slate-900 dark:text-white mt-1">
                {selectedSociety.societyName}
              </h3>
              <p className="text-xs text-slate-500">
                {selectedSociety.location}, {selectedSociety.city} · Plot: {selectedSociety.plotAreaSqMtrs.toLocaleString()} sq.mtrs
              </p>
            </div>

            {/* Consent gauge */}
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800/80 flex items-center gap-3">
              <div>
                <div className="text-[10.5px] text-slate-500">Statutory Consent:</div>
                <div className="font-bold text-base text-emerald-600 dark:text-emerald-400">
                  {selectedSociety.consentPercentage}% ({selectedSociety.consentedMembers}/{selectedSociety.totalMembers} Members)
                </div>
              </div>
              <CheckCircle2 className="w-6 h-6 text-emerald-500 shrink-0" />
            </div>
          </div>

          {/* FSI & Area Breakdown */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-slate-50 dark:bg-slate-900/60 p-3 rounded-xl border border-slate-100 dark:border-slate-800/80">
            <div>
              <span className="text-slate-500 block text-[10px]">Base FSI:</span>
              <strong className="text-slate-900 dark:text-white">{selectedSociety.baseFSI}</strong>
            </div>
            <div>
              <span className="text-slate-500 block text-[10px]">Sanctionable FSI:</span>
              <strong className="text-slate-900 dark:text-white">{selectedSociety.sanctionableFSI}</strong>
            </div>
            <div>
              <span className="text-slate-500 block text-[10px]">Saleable Component:</span>
              <strong className="text-blue-600 dark:text-blue-400">
                {selectedSociety.totalSaleableComponentSqFt.toLocaleString()} sqft
              </strong>
            </div>
            <div>
              <span className="text-slate-500 block text-[10px]">Carpet Entitlement:</span>
              <strong className="text-emerald-600 dark:text-emerald-400">
                +{selectedSociety.minimumCarpetEntitlementPct}% Extra Free Area
              </strong>
            </div>
          </div>
        </div>
      )}

      {/* ── CARPET ENTITLEMENT CALCULATOR & MEMBER REGISTER ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Entitlement Calculator */}
        <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <Maximize2 className="w-4 h-4 text-blue-600" />
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">
              Member Carpet Entitlement Estimator
            </h3>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Existing Carpet Area (sqft)
              </label>
              <input
                type="number"
                value={calcExistingCarpet}
                onChange={(e) => setCalcExistingCarpet(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Offered Entitlement %
              </label>
              <input
                type="number"
                value={calcEntitlementPct}
                onChange={(e) => setCalcEntitlementPct(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Hardship Transit Rent (₹ / sqft / mo)
              </label>
              <input
                type="number"
                value={calcHardshipRate}
                onChange={(e) => setCalcHardshipRate(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* Computed Results */}
          <div className="p-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200/80 dark:border-blue-800/80 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">Proposed New Flat Area:</span>
              <strong className="text-slate-900 dark:text-white font-bold">{entitledCarpetArea} sq.ft</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">Net Area Gain:</span>
              <strong className="text-emerald-600 font-bold">+{entitledCarpetArea - calcExistingCarpet} sq.ft</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">Monthly Displacement Rent:</span>
              <strong className="text-blue-600 font-bold">₹{monthlyTransitRent.toLocaleString()} / mo</strong>
            </div>
            <div className="flex justify-between pt-1 border-t border-blue-200 dark:border-blue-800">
              <span className="text-slate-600 dark:text-slate-400">Corpus Compensation:</span>
              <strong className="text-slate-900 dark:text-white font-bold">₹{(calcCorpus / 100000).toFixed(1)} Lakhs</strong>
            </div>
          </div>
        </div>

        {/* Member Register Table */}
        <div className="lg:col-span-2 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-blue-600" />
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                Society Member & Entitlement Register
              </h3>
            </div>
            <span className="text-xs text-slate-500">
              {selectedSociety?.members.length || 0} Registered Occupants
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-900/50 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 px-3">Flat</th>
                  <th className="py-2.5 px-3">Member Name</th>
                  <th className="py-2.5 px-3">Existing Carpet</th>
                  <th className="py-2.5 px-3">Entitled Carpet (+35%)</th>
                  <th className="py-2.5 px-3 text-right">Consent Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                {selectedSociety?.members.map((m, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">
                      #{m.flatNumber}
                    </td>
                    <td className="py-2.5 px-3 font-medium">{m.memberName}</td>
                    <td className="py-2.5 px-3 text-slate-500">{m.existingCarpetSqFt} sqft</td>
                    <td className="py-2.5 px-3 font-semibold text-blue-600 dark:text-blue-400">
                      {m.entitledCarpetSqFt} sqft
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        m.hasConsented
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                          : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                      }`}>
                        {m.hasConsented ? 'Consented' : 'Pending'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
