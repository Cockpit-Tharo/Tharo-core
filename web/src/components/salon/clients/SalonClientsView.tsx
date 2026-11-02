'use client';

import React, { useState, useEffect } from 'react';
import { Tenant } from '@/types';
import { SalonClient, SalonClientTreatment } from '@/types/salon';
import { apiClient } from '@/lib/api';
import {
  Users,
  Search,
  Plus,
  Phone,
  Mail,
  Calendar,
  Sparkles,
  CreditCard,
  AlertTriangle,
  RotateCw,
  Edit2,
  Trash2,
  X,
  CheckCircle2,
  Heart,
  Crown,
  History,
  MessageSquare,
  ArrowLeft,
  ChevronRight,
  ShieldAlert,
  Clock,
  Tag,
  Scissors
} from 'lucide-react';

interface SalonClientsViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  onNavigateToChats?: (phone?: string) => void;
  onBack?: () => void;
}

const SEGMENT_PILLS = [
  'All',
  'VIP',
  'Regular',
  'At-Risk',
  'New'
];

export const SalonClientsView: React.FC<SalonClientsViewProps> = ({
  tenant,
  isDarkMode,
  onNavigateToChats,
  onBack
}) => {
  const [clients, setClients] = useState<SalonClient[]>([]);
  const [selectedSegment, setSelectedSegment] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [selectedClientDrawer, setSelectedClientDrawer] = useState<SalonClient | null>(null);
  const [editingClient, setEditingClient] = useState<SalonClient | null>(null);

  // New treatment log form inside drawer
  const [treatmentForm, setTreatmentForm] = useState({
    serviceName: '',
    stylistName: 'Simran',
    price: 1500,
    colorFormula: '',
    notes: ''
  });

  // Client form data
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    email: '',
    gender: 'female' as 'female' | 'male' | 'other',
    segment: 'New' as 'VIP' | 'Regular' | 'New' | 'At-Risk' | 'Inactive',
    membershipTier: 'None' as 'None' | 'Silver' | 'Gold' | 'Platinum',
    preferredStylist: '',
    colorFormulaNotes: '',
    patchTestAlert: '',
    generalNotes: '',
    tags: [] as string[]
  });

  const fetchClients = async () => {
    setIsLoading(true);
    try {
      const res = await apiClient<{ clients: SalonClient[] }>('/api/salon/clients');
      if (res && res.clients && res.clients.length > 0) {
        setClients(res.clients);
      }
    } catch {
      // Fallback gracefully
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchClients();
  }, []);

  const handleOpenAdd = () => {
    setEditingClient(null);
    setFormData({
      name: '',
      phone: '+91 ',
      email: '',
      gender: 'female',
      segment: 'New',
      membershipTier: 'None',
      preferredStylist: '',
      colorFormulaNotes: '',
      patchTestAlert: '',
      generalNotes: '',
      tags: ['New Client']
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (c: SalonClient) => {
    setEditingClient(c);
    setFormData({
      name: c.name,
      phone: c.phone,
      email: c.email || '',
      gender: c.gender || 'female',
      segment: c.segment,
      membershipTier: c.membershipTier,
      preferredStylist: c.preferredStylist || '',
      colorFormulaNotes: c.colorFormulaNotes || '',
      patchTestAlert: c.patchTestAlert || '',
      generalNotes: c.generalNotes || '',
      tags: c.tags || []
    });
    setIsModalOpen(true);
  };

  const handleSaveClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.phone.trim()) return;

    if (editingClient) {
      // Update
      const updated = clients.map(c =>
        c._id === editingClient._id
          ? { ...c, ...formData }
          : c
      );
      setClients(updated);
      if (selectedClientDrawer && selectedClientDrawer._id === editingClient._id) {
        setSelectedClientDrawer({ ...selectedClientDrawer, ...formData });
      }
      try {
        await apiClient(`/api/salon/clients/${editingClient._id}`, {
          method: 'PUT',
          body: JSON.stringify(formData)
        });
      } catch {
        // Saved in local state
      }
    } else {
      // Create new
      const newClient: SalonClient = {
        _id: `cli_${Date.now()}`,
        tenantId: tenant?.id || 'tharo-demo',
        ...formData,
        loyaltyPoints: 100,
        walletBalance: 0,
        totalVisits: 0,
        totalSpent: 0,
        treatmentHistory: []
      };
      setClients([newClient, ...clients]);
      try {
        await apiClient('/api/salon/clients', {
          method: 'POST',
          body: JSON.stringify(formData)
        });
      } catch {
        // Saved in local state
      }
    }
    setIsModalOpen(false);
  };

  const handleDeleteClient = async (id: string) => {
    if (confirm('Are you sure you want to remove this client profile?')) {
      setClients(clients.filter(c => c._id !== id));
      if (selectedClientDrawer?._id === id) {
        setSelectedClientDrawer(null);
      }
      try {
        await apiClient(`/api/salon/clients/${id}`, { method: 'DELETE' });
      } catch {
        // Deleted in local state
      }
    }
  };

  const handleAddTreatment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClientDrawer || !treatmentForm.serviceName) return;

    const newTreatment: SalonClientTreatment = {
      date: new Date().toISOString(),
      serviceName: treatmentForm.serviceName,
      stylistName: treatmentForm.stylistName,
      price: treatmentForm.price,
      colorFormula: treatmentForm.colorFormula,
      notes: treatmentForm.notes
    };

    const updatedDrawer: SalonClient = {
      ...selectedClientDrawer,
      totalVisits: (selectedClientDrawer.totalVisits || 0) + 1,
      totalSpent: (selectedClientDrawer.totalSpent || 0) + treatmentForm.price,
      lastVisit: new Date().toISOString(),
      treatmentHistory: [newTreatment, ...(selectedClientDrawer.treatmentHistory || [])],
      ...(treatmentForm.colorFormula ? { colorFormulaNotes: treatmentForm.colorFormula } : {})
    };

    setSelectedClientDrawer(updatedDrawer);
    setClients(clients.map(c => c._id === updatedDrawer._id ? updatedDrawer : c));

    // Reset treatment form
    setTreatmentForm({
      serviceName: '',
      stylistName: 'Simran',
      price: 1500,
      colorFormula: '',
      notes: ''
    });

    try {
      await apiClient(`/api/salon/clients/${selectedClientDrawer._id}/treatment`, {
        method: 'POST',
        body: JSON.stringify(newTreatment)
      });
    } catch {
      // Recorded in state
    }
  };

  // Filter clients
  const filteredClients = clients.filter(c => {
    const matchesSegment = selectedSegment === 'All' || c.segment === selectedSegment;
    const matchesSearch =
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.phone.includes(searchQuery) ||
      (c.email && c.email.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (c.tags && c.tags.some(t => t.toLowerCase().includes(searchQuery.toLowerCase()))) ||
      (c.colorFormulaNotes && c.colorFormulaNotes.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesSegment && matchesSearch;
  });

  const vipCount = clients.filter(c => c.segment === 'VIP').length;
  const atRiskCount = clients.filter(c => c.segment === 'At-Risk').length;

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      {/* ── TOOLBAR: FILTERS, SEARCH & ACTIONS (Minimal, aligned, no duplicate headers) ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Segment Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-0.5 text-xs">
          {SEGMENT_PILLS.map(seg => {
            const isSelected = selectedSegment === seg;
            const count =
              seg === 'All'
                ? clients.length
                : clients.filter(c => c.segment === seg).length;

            return (
              <button
                key={seg}
                type="button"
                onClick={() => setSelectedSegment(seg)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer shrink-0 ${
                  isSelected
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-2xs'
                    : 'bg-white dark:bg-[#0f172a] text-slate-600 dark:text-slate-400 border border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <span>{seg === 'All' ? 'All Clients' : `${seg}`}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                    isSelected
                      ? 'bg-white/20 text-white dark:bg-slate-900/20 dark:text-slate-900 font-bold'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search & Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="relative flex-1 sm:w-60">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search clients..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 focus:outline-none focus:border-teal-500 text-slate-800 dark:text-slate-200 shadow-2xs"
            />
          </div>

          <button
            type="button"
            onClick={fetchClients}
            className="p-1.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 transition cursor-pointer shrink-0 shadow-2xs"
            title="Refresh Client Roster"
          >
            <RotateCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={handleOpenAdd}
            className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-2xs transition cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Add Client</span>
            <span className="sm:hidden">Add</span>
          </button>
        </div>
      </div>

      {/* ── 4 KPI HIGHLIGHTS BAR (Aligned, uniform dimensions) ── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex items-center justify-between min-h-[76px]">
          <div>
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Total Client Database</div>
            <div className="text-xl font-black font-mono text-slate-900 dark:text-white mt-0.5">{clients.length}</div>
          </div>
          <Users className="w-5 h-5 text-teal-600 shrink-0" />
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex items-center justify-between min-h-[76px]">
          <div>
            <div className="text-[11px] font-semibold text-purple-600 dark:text-purple-400">VIP Platinum / Gold</div>
            <div className="text-xl font-black font-mono text-purple-950 dark:text-purple-100 mt-0.5">{vipCount}</div>
          </div>
          <Crown className="w-5 h-5 text-purple-600 shrink-0" />
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex items-center justify-between min-h-[76px]">
          <div>
            <div className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">At-Risk (Win-Back Due)</div>
            <div className="text-xl font-black font-mono text-rose-950 dark:text-rose-100 mt-0.5">{atRiskCount}</div>
          </div>
          <Clock className="w-5 h-5 text-rose-600 shrink-0" />
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex items-center justify-between min-h-[76px]">
          <div>
            <div className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">Active Packages</div>
            <div className="text-xl font-black font-mono text-amber-950 dark:text-amber-100 mt-0.5">2 Passes</div>
          </div>
          <Sparkles className="w-5 h-5 text-amber-600 shrink-0" />
        </div>
      </div>

      {/* ── UNIFORM CLIENTS CARD GRID ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filteredClients.map(client => {
          const isVip = client.segment === 'VIP';
          const isAtRisk = client.segment === 'At-Risk';

          return (
            <div
              key={client._id}
              className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs hover:shadow-xs hover:border-teal-500/40 transition duration-200 flex flex-col justify-between group h-full min-h-[210px]"
            >
              <div className="space-y-2.5">
                {/* Header: Name, Tier, Phone & Segment Badge */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h3
                        className="text-sm font-bold text-slate-950 dark:text-white truncate"
                        title={client.name}
                      >
                        {client.name}
                      </h3>
                      {client.membershipTier !== 'None' && (
                        <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30 flex items-center gap-0.5">
                          <Crown className="w-2.5 h-2.5" />
                          <span>{client.membershipTier}</span>
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 flex items-center gap-1 mt-0.5">
                      <Phone className="w-3 h-3 text-slate-400" />
                      <span>{client.phone}</span>
                    </div>
                  </div>

                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                      isVip
                        ? 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30'
                        : isAtRisk
                        ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 animate-pulse'
                        : 'bg-teal-500/15 text-teal-700 dark:text-teal-300'
                    }`}
                  >
                    {client.segment}
                  </span>
                </div>

                {/* Middle Box: Consistent Height for Allergies, Formulas & Tags */}
                <div className="space-y-1.5 min-h-[64px] flex flex-col justify-center">
                  {client.patchTestAlert ? (
                    <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-300 text-[10.5px] flex items-start gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                      <span className="line-clamp-1">{client.patchTestAlert}</span>
                    </div>
                  ) : null}

                  {client.colorFormulaNotes ? (
                    <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/60 dark:border-slate-700/60 text-[10.5px] space-y-0.5">
                      <div className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1 text-[10px]">
                        <Scissors className="w-3 h-3 text-teal-600" />
                        <span>Color Formula</span>
                      </div>
                      <p className="text-slate-500 dark:text-slate-400 font-mono text-[10px] line-clamp-1">
                        {client.colorFormulaNotes}
                      </p>
                    </div>
                  ) : null}

                  {client.tags && client.tags.length > 0 && !client.patchTestAlert && !client.colorFormulaNotes ? (
                    <div className="flex flex-wrap gap-1 py-1">
                      {client.tags.map((t, idx) => (
                        <span
                          key={idx}
                          className="text-[9.5px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200/50 dark:border-slate-700/50"
                        >
                          #{t}
                        </span>
                      ))}
                    </div>
                  ) : null}

                  {!client.patchTestAlert && !client.colorFormulaNotes && (!client.tags || client.tags.length === 0) ? (
                    <div className="text-[11px] text-slate-400 italic py-1 flex items-center gap-1.5">
                      <span>General consultation on file • No scalp alerts</span>
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Stats & Actions Footer (Horizontally Aligned Across Cards) */}
              <div className="pt-3 mt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs">
                <div>
                  <div className="text-[10px] text-slate-400">
                    {client.totalVisits} visits • <span className="font-bold text-slate-900 dark:text-white font-mono">₹{client.totalSpent}</span>
                  </div>
                  <div className="text-[9.5px] text-teal-600 dark:text-teal-400 font-semibold mt-0.5 font-mono">
                    {client.loyaltyPoints} Loyalty Pts
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onNavigateToChats?.(client.phone)}
                    className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 transition"
                    title="Send WhatsApp Message"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedClientDrawer(client)}
                    className="px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold text-[11px] flex items-center gap-1 shadow-2xs transition"
                  >
                    <span>360° Profile</span>
                    <ChevronRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {filteredClients.length === 0 && (
        <div className="flex-1 flex flex-col items-center justify-center p-12 text-center bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs">
          <Users className="w-8 h-8 text-slate-400 mb-2" />
          <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300">No clients found</h3>
          <p className="text-xs text-slate-400 mt-1 max-w-xs">
            No clients matched "{searchQuery}" in segment "{selectedSegment}".
          </p>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="mt-3 px-3.5 py-1.5 rounded-xl bg-teal-600 text-white font-bold text-xs flex items-center gap-1 shadow-2xs transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Client</span>
          </button>
        </div>
      )}

      {/* ── Client 360° Profile Slide-in Drawer (Fixed Header, Scrollable Body, Fixed Footer) ── */}
      {selectedClientDrawer && (
        <div className="fixed inset-0 z-50 flex items-center justify-end bg-black/50 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="w-full max-w-xl h-full bg-white dark:bg-[#0f172a] shadow-2xl flex flex-col border-l border-slate-200 dark:border-slate-800 animate-in slide-in-from-right duration-250">
            {/* Fixed Drawer Header */}
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between shrink-0 bg-white dark:bg-[#0f172a]">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-black text-slate-950 dark:text-white">
                    {selectedClientDrawer.name}
                  </h2>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 border border-teal-200/60">
                    {selectedClientDrawer.segment}
                  </span>
                </div>
                <div className="text-xs text-slate-500 font-mono mt-1 flex items-center gap-3">
                  <span>{selectedClientDrawer.phone}</span>
                  {selectedClientDrawer.email && <span>• {selectedClientDrawer.email}</span>}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenEdit(selectedClientDrawer)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                  title="Edit Client Profile"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedClientDrawer(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Scrollable Drawer Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4 scrollbar-none">
              {/* Client Metrics Strip */}
              <div className="grid grid-cols-3 gap-3 text-center p-3 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                <div>
                  <div className="text-[10px] text-slate-400 font-semibold uppercase">Lifetime Spend</div>
                  <div className="text-base font-black text-slate-950 dark:text-white font-mono mt-0.5">
                    ₹{selectedClientDrawer.totalSpent}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400 font-semibold uppercase">Total Visits</div>
                  <div className="text-base font-black text-slate-950 dark:text-white font-mono mt-0.5">
                    {selectedClientDrawer.totalVisits}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400 font-semibold uppercase">Loyalty Balance</div>
                  <div className="text-base font-black text-teal-600 font-mono mt-0.5">
                    {selectedClientDrawer.loyaltyPoints} pts
                  </div>
                </div>
              </div>

              {/* Consultation & Color Formula Vault */}
              <div className="p-4 rounded-2xl bg-teal-500/5 border border-teal-500/20 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-xs text-teal-800 dark:text-teal-300 flex items-center gap-1.5">
                    <Scissors className="w-4 h-4 text-teal-600" />
                    <span>Color Formula & Consultation Dossier</span>
                  </div>
                  {selectedClientDrawer.preferredStylist && (
                    <span className="text-[10px] text-slate-500">
                      Stylist: <span className="font-bold text-slate-800 dark:text-white">{selectedClientDrawer.preferredStylist}</span>
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300 font-mono bg-white dark:bg-slate-800 p-2.5 rounded-xl border border-slate-200/60 dark:border-slate-700/60 leading-relaxed">
                  {selectedClientDrawer.colorFormulaNotes || 'No custom color formulas logged yet.'}
                </p>
                {selectedClientDrawer.patchTestAlert && (
                  <div className="text-[11px] text-amber-700 dark:text-amber-400 font-semibold flex items-center gap-1 mt-1">
                    <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                    <span>Alert: {selectedClientDrawer.patchTestAlert}</span>
                  </div>
                )}
              </div>

              {/* Active Prepaid Packages */}
              {selectedClientDrawer.packages && selectedClientDrawer.packages.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    <span>Active Prepaid Passes & Packages</span>
                  </h4>
                  <div className="space-y-1.5">
                    {selectedClientDrawer.packages.map((pkg, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-between text-xs"
                      >
                        <div>
                          <div className="font-bold text-amber-950 dark:text-amber-100">{pkg.name}</div>
                          <div className="text-[10.5px] text-amber-700 dark:text-amber-300">
                            {pkg.remainingSessions} of {pkg.totalSessions} sessions remaining
                          </div>
                        </div>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500 text-white">
                          Active Pass
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Log New Service / Treatment Quick Form */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-3">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5 text-teal-600" />
                  <span>Log Treatment Completed Today</span>
                </h4>

                <form onSubmit={handleAddTreatment} className="space-y-2 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      required
                      placeholder="Service (e.g. Balayage)"
                      value={treatmentForm.serviceName}
                      onChange={e => setTreatmentForm({ ...treatmentForm, serviceName: e.target.value })}
                      className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      placeholder="Stylist Name (e.g. Simran)"
                      value={treatmentForm.stylistName}
                      onChange={e => setTreatmentForm({ ...treatmentForm, stylistName: e.target.value })}
                      className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      placeholder="Price (₹)"
                      value={treatmentForm.price}
                      onChange={e => setTreatmentForm({ ...treatmentForm, price: parseFloat(e.target.value) || 0 })}
                      className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono font-bold text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      placeholder="Formula / Shade (optional)"
                      value={treatmentForm.colorFormula}
                      onChange={e => setTreatmentForm({ ...treatmentForm, colorFormula: e.target.value })}
                      className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold transition shadow-2xs"
                  >
                    Record Treatment in Client History
                  </button>
                </form>
              </div>

              {/* Treatment History Timeline */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-teal-600" />
                  <span>Treatment History Timeline</span>
                </h4>

                <div className="space-y-2 max-h-56 overflow-y-auto scrollbar-none">
                  {selectedClientDrawer.treatmentHistory && selectedClientDrawer.treatmentHistory.length > 0 ? (
                    selectedClientDrawer.treatmentHistory.map((t, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between text-xs"
                      >
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white">{t.serviceName}</div>
                          <div className="text-[10px] text-slate-400">
                            Stylist: {t.stylistName} • {new Date(t.date).toLocaleDateString()}
                          </div>
                          {t.notes && <div className="text-[10px] text-slate-500 mt-0.5">{t.notes}</div>}
                        </div>
                        <div className="font-black text-slate-950 dark:text-white font-mono">
                          ₹{t.price}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="text-center p-4 text-xs text-slate-400">
                      No treatments recorded yet.
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Fixed Drawer Footer */}
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 shrink-0 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/50">
              <button
                type="button"
                onClick={() => handleDeleteClient(selectedClientDrawer._id)}
                className="text-xs text-rose-600 hover:text-rose-700 font-semibold"
              >
                Delete Client
              </button>

              <button
                type="button"
                onClick={() => {
                  onNavigateToChats?.(selectedClientDrawer.phone);
                  setSelectedClientDrawer(null);
                }}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-2xs transition"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Open in WhatsApp</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Add / Edit Client Modal ── */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-[#0f172a] rounded-3xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-teal-500/10 text-teal-600 flex items-center justify-center">
                  <Users className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                  {editingClient ? 'Edit Client Dossier' : 'Add New Salon Client'}
                </h3>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveClient} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Client Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Kavita Sundaram"
                    value={formData.name}
                    onChange={e => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    WhatsApp Phone *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="+91 98765 43210"
                    value={formData.phone}
                    onChange={e => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Segment
                  </label>
                  <select
                    value={formData.segment}
                    onChange={e => setFormData({ ...formData, segment: e.target.value as any })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  >
                    <option value="New">New</option>
                    <option value="Regular">Regular</option>
                    <option value="VIP">VIP</option>
                    <option value="At-Risk">At-Risk</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Membership Tier
                  </label>
                  <select
                    value={formData.membershipTier}
                    onChange={e => setFormData({ ...formData, membershipTier: e.target.value as any })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  >
                    <option value="None">None</option>
                    <option value="Silver">Silver</option>
                    <option value="Gold">Gold</option>
                    <option value="Platinum">Platinum</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Preferred Stylist
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Simran"
                    value={formData.preferredStylist}
                    onChange={e => setFormData({ ...formData, preferredStylist: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Color Formula / Treatment Dossier
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Majirel 7.1 + 20vol root tap; 9.12 gloss on balayage ends..."
                  value={formData.colorFormulaNotes}
                  onChange={e => setFormData({ ...formData, colorFormulaNotes: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono text-[11px]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1 text-amber-700 dark:text-amber-400">
                  Scalp Sensitivity / Allergy Alert (if any)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Sensitive to ammonia fumes - low fragrance only"
                  value={formData.patchTestAlert}
                  onChange={e => setFormData({ ...formData, patchTestAlert: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-amber-500/5 border border-amber-500/20 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold shadow-xs transition"
                >
                  {editingClient ? 'Save Profile' : 'Create Client Dossier'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default SalonClientsView;
