'use client';

import React, { useState, useEffect } from 'react';
import {
  FileCheck,
  Search,
  Plus,
  ArrowRight,
  ShieldCheck,
  DollarSign,
  Calendar,
  MessageSquare,
  Clock,
  CheckCircle2,
  AlertTriangle,
  History
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { RealEstateDeal, CountryCode } from '@/types/realEstate';

const STAGES: RealEstateDeal['stage'][] = [
  'Qualified',
  'Proposal',
  'Negotiation',
  'Token Received',
  'Agreement Executed',
  'Closed Won'
];

export const RealEstateDealsView: React.FC = () => {
  const [deals, setDeals] = useState<RealEstateDeal[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDealForOffer, setSelectedDealForOffer] = useState<RealEstateDeal | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  // Counter-offer state
  const [offerBy, setOfferBy] = useState<'Buyer' | 'Developer' | 'Seller'>('Buyer');
  const [offerAmount, setOfferAmount] = useState(53000000);
  const [offerTerms, setOfferTerms] = useState('Payment linked 20:80 scheme with 1 car park waived');

  // New Deal state
  const [formClient, setFormClient] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formAgent, setFormAgent] = useState('Vikram Singhania');
  const [formProperty, setFormProperty] = useState('');
  const [formValue, setFormValue] = useState(55000000);
  const [formCountry, setFormCountry] = useState<CountryCode>('IN');

  const fetchDeals = async () => {
    try {
      setLoading(true);
      const res = await apiClient('/api/real-estate/deals');
      if (res?.deals) setDeals(res.deals);
    } catch {
      // Fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDeals();
  }, []);

  const handleAddOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDealForOffer) return;
    try {
      await apiClient(`/api/real-estate/deals/${selectedDealForOffer._id}/offer`, {
        method: 'POST',
        body: JSON.stringify({
          offeredBy: offerBy,
          amount: Number(offerAmount),
          terms: offerTerms
        })
      });
      setSelectedDealForOffer(null);
      fetchDeals();
    } catch (err: any) {
      alert(`Error recording offer: ${err.message}`);
    }
  };

  const handleCreateDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const grossComm = Math.round(Number(formValue) * 0.02);
      const payload = {
        dealNumber: `DL-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
        clientName: formClient,
        clientPhone: formPhone,
        agentName: formAgent,
        propertyOrUnitTitle: formProperty,
        dealType: 'Sale',
        dealValue: Number(formValue),
        commissionPercentage: 2,
        grossCommission: grossComm,
        currency: formCountry === 'AE' ? 'AED' : 'INR',
        stage: 'Qualified',
        country: formCountry,
        expectedCloseDate: new Date(Date.now() + 30 * 86400000),
        offers: [
          {
            offeredBy: 'Buyer',
            amount: Number(formValue),
            terms: 'Standard terms',
            date: new Date(),
            status: 'Pending'
          }
        ]
      };

      await apiClient('/api/real-estate/deals', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      setIsCreateOpen(false);
      fetchDeals();
    } catch (err: any) {
      alert(`Error creating deal: ${err.message}`);
    }
  };

  const formatPrice = (val: number, cur: string = 'INR') => {
    if (cur === 'AED') return `AED ${val.toLocaleString()}`;
    if (val >= 10000000) return `₹${(val / 10000000).toFixed(2)} Cr`;
    if (val >= 100000) return `₹${(val / 100000).toFixed(2)} L`;
    return `₹${val.toLocaleString()}`;
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
      {/* ── HEADER ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            Sales Pipeline, Deals & Negotiation Kanban
          </h2>
          <p className="text-xs text-slate-500">
            Multi-stage deal flow, counter-offer history, escrow milestones, and broker commissions.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setFormClient('');
            setFormPhone('');
            setFormProperty('');
            setIsCreateOpen(true);
          }}
          className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition flex items-center gap-1.5 shadow-xs cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>New Deal Pipeline</span>
        </button>
      </div>

      {/* ── KANBAN COLUMNS ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        {STAGES.map((stage) => {
          const stageDeals = deals.filter((d) => d.stage === stage);
          const stageTotal = stageDeals.reduce((acc, d) => acc + (d.dealValue || 0), 0);

          return (
            <div
              key={stage}
              className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 p-3 flex flex-col space-y-2.5 min-h-[450px]"
            >
              <div className="flex items-center justify-between pb-2 border-b border-slate-200/80 dark:border-slate-800">
                <span className="font-bold text-xs text-slate-800 dark:text-slate-200 truncate">
                  {stage}
                </span>
                <span className="w-5 h-5 rounded-full bg-slate-200 dark:bg-slate-800 text-[10px] font-bold text-slate-700 dark:text-slate-300 flex items-center justify-center">
                  {stageDeals.length}
                </span>
              </div>

              <div className="text-[10px] text-slate-500 font-medium">
                {stageTotal > 0 ? formatPrice(stageTotal, 'INR') : '₹0'}
              </div>

              <div className="flex-1 space-y-2 overflow-y-auto">
                {stageDeals.map((deal) => (
                  <div
                    key={deal._id}
                    onClick={() => setSelectedDealForOffer(deal)}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] shadow-2xs hover:shadow-md transition cursor-pointer space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400">
                        {deal.dealNumber}
                      </span>
                      <span className="text-[9.5px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-semibold">
                        {deal.dealType}
                      </span>
                    </div>

                    <div className="font-bold text-xs text-slate-900 dark:text-white line-clamp-1">
                      {deal.propertyOrUnitTitle}
                    </div>

                    <div className="text-[11px] text-slate-600 dark:text-slate-400 font-medium">
                      Buyer: {deal.clientName}
                    </div>

                    <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px]">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {formatPrice(deal.dealValue, deal.currency)}
                      </span>
                      <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                        Comm: {formatPrice(deal.grossCommission, deal.currency)}
                      </span>
                    </div>

                    {deal.offers && deal.offers.length > 0 && (
                      <div className="text-[10px] text-slate-400 flex items-center gap-1">
                        <History className="w-3 h-3" />
                        <span>{deal.offers.length} offer revisions</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* ── COUNTER-OFFER & OBJECTION LOG MODAL ── */}
      {selectedDealForOffer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <span className="text-[10px] font-bold text-blue-600 uppercase">
                  Negotiation Deal Room
                </span>
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  {selectedDealForOffer.dealNumber} · {selectedDealForOffer.propertyOrUnitTitle}
                </h3>
                <p className="text-xs text-slate-500">
                  Client: {selectedDealForOffer.clientName} ({selectedDealForOffer.clientPhone})
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedDealForOffer(null)}
                className="text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                Close ✕
              </button>
            </div>

            {/* Offer History Log */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Offer & Counter-Offer Trail:
              </div>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {selectedDealForOffer.offers.map((off, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800/80 flex items-start justify-between text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 dark:text-white">
                          By: {off.offeredBy}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {new Date(off.date).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-400 mt-0.5 text-[11px]">
                        Terms: {off.terms || 'Standard conditions'}
                      </p>
                    </div>

                    <div className="text-right">
                      <div className="font-bold text-slate-900 dark:text-white">
                        {formatPrice(off.amount, selectedDealForOffer.currency)}
                      </div>
                      <span className={`text-[9.5px] font-semibold px-1.5 py-0.5 rounded ${
                        off.status === 'Accepted' ? 'bg-emerald-100 text-emerald-800' :
                        off.status === 'Countered' ? 'bg-amber-100 text-amber-800' :
                        'bg-slate-200 text-slate-700'
                      }`}>
                        {off.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Log New Counter-Offer Form */}
            <form onSubmit={handleAddOffer} className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs">
              <div className="font-bold text-slate-900 dark:text-white">Log Counter-Offer</div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Offered By
                  </label>
                  <select
                    value={offerBy}
                    onChange={(e) => setOfferBy(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                  >
                    <option value="Buyer">Buyer</option>
                    <option value="Developer">Developer / Builder</option>
                    <option value="Seller">Secondary Seller</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Offer Amount ({selectedDealForOffer.currency})
                  </label>
                  <input
                    type="number"
                    required
                    value={offerAmount}
                    onChange={(e) => setOfferAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Payment Milestone Terms & Inclusions
                </label>
                <input
                  type="text"
                  value={offerTerms}
                  onChange={(e) => setOfferTerms(e.target.value)}
                  placeholder="e.g. 10% token, 40% on casting, 50% on handover"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedDealForOffer(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-xs cursor-pointer"
                >
                  Submit Counter-Offer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── CREATE DEAL MODAL ── */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <h3 className="font-bold text-base text-slate-900 dark:text-white">
              Initiate New Deal Pipeline
            </h3>

            <form onSubmit={handleCreateDeal} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Buyer Name *
                </label>
                <input
                  type="text"
                  required
                  value={formClient}
                  onChange={(e) => setFormClient(e.target.value)}
                  placeholder="e.g. Aditi Sharma"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Buyer Contact Phone *
                  </label>
                  <input
                    type="text"
                    required
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder="+91 98201 12345"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Country Jurisdiction
                  </label>
                  <select
                    value={formCountry}
                    onChange={(e) => setFormCountry(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                  >
                    <option value="IN">India (RERA)</option>
                    <option value="AE">Dubai (DLD)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Property or Unit Specification *
                </label>
                <input
                  type="text"
                  required
                  value={formProperty}
                  onChange={(e) => setFormProperty(e.target.value)}
                  placeholder="e.g. Skyline Elysium A-1002 (3BHK)"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Target Deal Value ({formCountry === 'AE' ? 'AED' : 'INR'}) *
                </label>
                <input
                  type="number"
                  required
                  value={formValue}
                  onChange={(e) => setFormValue(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-xs cursor-pointer"
                >
                  Create Deal Pipeline
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
