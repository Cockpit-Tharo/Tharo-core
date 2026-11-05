'use client';

import React, { useState, useEffect } from 'react';
import {
  Users,
  Search,
  Plus,
  Filter,
  Phone,
  Mail,
  MapPin,
  Clock,
  Sparkles,
  Edit2,
  Trash2,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  MessageSquare,
  DollarSign
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { RealEstateLead, CountryCode } from '@/types/realEstate';

interface RealEstateLeadsViewProps {
  onSelectCustomer?: (customer: any) => void;
  onNavigateToChats?: () => void;
}

export const RealEstateLeadsView: React.FC<RealEstateLeadsViewProps> = ({
  onSelectCustomer,
  onNavigateToChats
}) => {
  const [leads, setLeads] = useState<RealEstateLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [stageFilter, setStageFilter] = useState('all');
  const [countryFilter, setCountryFilter] = useState('all');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<RealEstateLead | null>(null);

  // Form state
  const [formName, setFormName] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formCountry, setFormCountry] = useState<CountryCode>('IN');
  const [formSource, setFormSource] = useState<RealEstateLead['source']>('Meta Ads');
  const [formPreferredType, setFormPreferredType] = useState<RealEstateLead['preferredType']>('Apartment');
  const [formBudgetMin, setFormBudgetMin] = useState(30000000);
  const [formBudgetMax, setFormBudgetMax] = useState(50000000);
  const [formLocations, setFormLocations] = useState('BKC, Worli');
  const [formNotes, setFormNotes] = useState('');

  const fetchLeads = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (searchTerm) params.set('search', searchTerm);
      if (stageFilter !== 'all') params.set('stage', stageFilter);
      if (countryFilter !== 'all') params.set('country', countryFilter);

      const res = await apiClient(`/api/real-estate/leads?${params.toString()}`);
      if (res?.leads) setLeads(res.leads);
    } catch {
      // Fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLeads();
  }, [stageFilter, countryFilter]);

  const handleSaveLead = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        name: formName,
        phone: formPhone,
        email: formEmail,
        country: formCountry,
        source: formSource,
        preferredType: formPreferredType,
        budgetMin: Number(formBudgetMin),
        budgetMax: Number(formBudgetMax),
        currency: formCountry === 'AE' ? 'AED' : 'INR',
        preferredLocations: formLocations.split(',').map((l) => l.trim()),
        notes: formNotes,
        score: 85,
        stage: 'New',
        slaStatus: 'healthy',
        pipoInsight: 'Newly registered enquiry. High intent based on budget range.'
      };

      if (editingLead) {
        await apiClient(`/api/real-estate/leads/${editingLead._id}`, {
          method: 'PUT',
          body: JSON.stringify(payload)
        });
      } else {
        await apiClient('/api/real-estate/leads', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
      }

      setIsCreateOpen(false);
      setEditingLead(null);
      fetchLeads();
    } catch (err: any) {
      alert(`Error saving lead: ${err.message}`);
    }
  };

  const handleUpdateStage = async (leadId: string, newStage: RealEstateLead['stage']) => {
    try {
      await apiClient(`/api/real-estate/leads/${leadId}`, {
        method: 'PUT',
        body: JSON.stringify({ stage: newStage })
      });
      fetchLeads();
    } catch (err: any) {
      alert(`Error updating stage: ${err.message}`);
    }
  };

  const handleDeleteLead = async (leadId: string) => {
    if (!confirm('Are you sure you want to delete this lead?')) return;
    try {
      await apiClient(`/api/real-estate/leads/${leadId}`, { method: 'DELETE' });
      fetchLeads();
    } catch (err: any) {
      alert(`Error deleting lead: ${err.message}`);
    }
  };

  const openEdit = (lead: RealEstateLead) => {
    setEditingLead(lead);
    setFormName(lead.name);
    setFormPhone(lead.phone);
    setFormEmail(lead.email || '');
    setFormCountry(lead.country);
    setFormSource(lead.source);
    setFormPreferredType(lead.preferredType);
    setFormBudgetMin(lead.budgetMin);
    setFormBudgetMax(lead.budgetMax);
    setFormLocations(lead.preferredLocations.join(', '));
    setFormNotes(lead.notes || '');
    setIsCreateOpen(true);
  };

  const formatPrice = (val: number, cur: string) => {
    if (cur === 'AED') return `AED ${val.toLocaleString()}`;
    if (val >= 10000000) return `₹${(val / 10000000).toFixed(2)} Cr`;
    if (val >= 100000) return `₹${(val / 100000).toFixed(2)} L`;
    return `₹${val.toLocaleString()}`;
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
      {/* ── HEADER ACTIONS & SEARCH BAR ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            Buyer CRM & Lead Intelligence
          </h2>
          <p className="text-xs text-slate-500">
            Real-time lead routing, SLA tracking, property matching and WhatsApp communication.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingLead(null);
            setFormName('');
            setFormPhone('');
            setFormEmail('');
            setFormNotes('');
            setIsCreateOpen(true);
          }}
          className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition flex items-center gap-1.5 shadow-xs cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Lead</span>
        </button>
      </div>

      {/* ── FILTER TOOLBAR ── */}
      <div className="p-3 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search leads by name, phone, or email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && fetchLeads()}
            className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
          />
        </div>

        <select
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value)}
          className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-300 font-medium cursor-pointer"
        >
          <option value="all">All Stages</option>
          <option value="New">New</option>
          <option value="Contacted">Contacted</option>
          <option value="Site Visit Scheduled">Site Visit Scheduled</option>
          <option value="Visited">Visited</option>
          <option value="Negotiation">Negotiation</option>
          <option value="Booked">Booked</option>
          <option value="Lost">Lost</option>
        </select>

        <select
          value={countryFilter}
          onChange={(e) => setCountryFilter(e.target.value)}
          className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-300 font-medium cursor-pointer"
        >
          <option value="all">All Countries</option>
          <option value="IN">India (RERA)</option>
          <option value="AE">Dubai (DLD)</option>
        </select>
      </div>

      {/* ── LEADS TABLE ── */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-900/50 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4">Lead / Buyer</th>
                <th className="py-3 px-3">Preference & Budget</th>
                <th className="py-3 px-3">Source & Location</th>
                <th className="py-3 px-3">Lead Score & SLA</th>
                <th className="py-3 px-3">Pipeline Stage</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-slate-700 dark:text-slate-300">
              {leads.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-slate-500">
                    No leads found matching current criteria.
                  </td>
                </tr>
              ) : (
                leads.map((lead) => (
                  <tr key={lead._id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition">
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900 dark:text-white">{lead.name}</div>
                      <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-500">
                        <span className="flex items-center gap-1">
                          <Phone className="w-3 h-3" />
                          {lead.phone}
                        </span>
                        {lead.email && (
                          <span className="hidden sm:flex items-center gap-1">
                            <Mail className="w-3 h-3" />
                            {lead.email}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-3 px-3">
                      <div className="font-medium text-slate-900 dark:text-white">{lead.preferredType}</div>
                      <div className="text-[11px] text-slate-500">
                        {formatPrice(lead.budgetMin, lead.currency)} - {formatPrice(lead.budgetMax, lead.currency)}
                      </div>
                    </td>

                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1 font-medium text-slate-800 dark:text-slate-200">
                        <MapPin className="w-3 h-3 text-slate-400" />
                        <span>{lead.preferredLocations.join(', ')}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {lead.source} · {lead.country === 'AE' ? 'Dubai' : 'India'}
                      </div>
                    </td>

                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400 font-bold flex items-center justify-center text-xs">
                          {lead.score}
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            lead.slaStatus === 'healthy'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : lead.slaStatus === 'warning'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                              : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                          }`}
                        >
                          SLA {lead.slaStatus}
                        </span>
                      </div>
                    </td>

                    <td className="py-3 px-3">
                      <select
                        value={lead.stage}
                        onChange={(e) => handleUpdateStage(lead._id, e.target.value as any)}
                        className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
                      >
                        <option value="New">New</option>
                        <option value="Contacted">Contacted</option>
                        <option value="Site Visit Scheduled">Site Visit Scheduled</option>
                        <option value="Visited">Visited</option>
                        <option value="Negotiation">Negotiation</option>
                        <option value="Booked">Booked</option>
                        <option value="Lost">Lost</option>
                      </select>
                    </td>

                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {onNavigateToChats && (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectCustomer?.({ phone: lead.phone, name: lead.name });
                              onNavigateToChats();
                            }}
                            className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 text-emerald-600 dark:text-emerald-400 transition cursor-pointer"
                            title="Open WhatsApp Chat"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEdit(lead)}
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition cursor-pointer"
                          title="Edit Lead"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteLead(lead._id)}
                          className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-400 transition cursor-pointer"
                          title="Delete Lead"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── CREATE / EDIT LEAD MODAL ── */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <h3 className="font-bold text-base text-slate-900 dark:text-white">
              {editingLead ? 'Edit Real Estate Lead' : 'Create New Lead / Buyer Ingestion'}
            </h3>

            <form onSubmit={handleSaveLead} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g. Vikramaditya Birla"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Phone Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder="+91 98200 12345"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="buyer@domain.com"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Acquisition Source
                  </label>
                  <select
                    value={formSource}
                    onChange={(e) => setFormSource(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                  >
                    <option value="Meta Ads">Meta Ads</option>
                    <option value="Google Ads">Google Ads</option>
                    <option value="PropertyFinder">PropertyFinder</option>
                    <option value="99acres">99acres</option>
                    <option value="MagicBricks">MagicBricks</option>
                    <option value="Bayut">Bayut</option>
                    <option value="Walk-in">Walk-in</option>
                    <option value="Referral">Referral</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Property Type
                  </label>
                  <select
                    value={formPreferredType}
                    onChange={(e) => setFormPreferredType(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                  >
                    <option value="Apartment">Apartment</option>
                    <option value="Villa">Villa</option>
                    <option value="Penthouse">Penthouse</option>
                    <option value="Commercial Office">Commercial Office</option>
                    <option value="Retail Shop">Retail Shop</option>
                    <option value="Plot">Plot</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Budget Min ({formCountry === 'AE' ? 'AED' : 'INR'})
                  </label>
                  <input
                    type="number"
                    value={formBudgetMin}
                    onChange={(e) => setFormBudgetMin(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Budget Max ({formCountry === 'AE' ? 'AED' : 'INR'})
                  </label>
                  <input
                    type="number"
                    value={formBudgetMax}
                    onChange={(e) => setFormBudgetMax(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Preferred Communities / Locations (comma separated)
                </label>
                <input
                  type="text"
                  value={formLocations}
                  onChange={(e) => setFormLocations(e.target.value)}
                  placeholder="e.g. BKC, Worli, Lower Parel"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Notes & Special Requirements
                </label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="e.g. Needs immediate possession, sea facing only, Vastu compliant."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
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
                  {editingLead ? 'Update Lead' : 'Create Lead'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
