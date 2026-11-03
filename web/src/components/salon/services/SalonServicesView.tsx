'use client';

import React, { useState, useEffect } from 'react';
import { Tenant } from '@/types';
import { SalonService } from '@/types/salon';
import { apiClient } from '@/lib/api';
import {
  Scissors,
  Plus,
  Search,
  Clock,
  CreditCard,
  Percent,
  CheckCircle2,
  X,
  Edit2,
  Trash2,
  Sparkles,
  ArrowLeft,
  RotateCw,
  Tag,
  Filter
} from 'lucide-react';

interface SalonServicesViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  onBack?: () => void;
}

const DEFAULT_CATEGORIES = [
  'All',
  'Haircuts & Styling',
  'Hair Color & Balayage',
  'Keratin & Hair Spa',
  'Skin & Facials',
  'Nails & Manicure',
  'Bridal & Grooming'
];

const INITIAL_DEMO_SERVICES: SalonService[] = [
  {
    _id: 'srv_1',
    tenantId: 'tharo-demo',
    name: 'Precision Layer Cut & Blow Dry',
    category: 'Haircuts & Styling',
    description: 'Customized consultation, precision section cutting, wash, and signature blowout.',
    durationMinutes: 45,
    price: 950,
    costPrice: 50,
    commissionRate: 20,
    isActive: true
  },
  {
    _id: 'srv_2',
    tenantId: 'tharo-demo',
    name: 'Classic Scissor Cut & Texture Beard Trim',
    category: 'Haircuts & Styling',
    description: 'Ergonomic shear shaping, taper fade edges, and soothing aftershave mist.',
    durationMinutes: 40,
    price: 750,
    costPrice: 40,
    commissionRate: 20,
    isActive: true
  },
  {
    _id: 'srv_3',
    tenantId: 'tharo-demo',
    name: 'French Balayage & Gloss Toner',
    category: 'Hair Color & Balayage',
    description: 'Freehand dimensional light painting with ammonia-free conditioning gloss toner.',
    durationMinutes: 120,
    price: 4500,
    costPrice: 600,
    commissionRate: 18,
    isActive: true
  },
  {
    _id: 'srv_4',
    tenantId: 'tharo-demo',
    name: 'Express Root Touch-Up & Color Lock',
    category: 'Hair Color & Balayage',
    description: '100% grey coverage root re-growth application with color-locking shine seal.',
    durationMinutes: 45,
    price: 1650,
    costPrice: 200,
    commissionRate: 15,
    isActive: true
  },
  {
    _id: 'srv_5',
    tenantId: 'tharo-demo',
    name: 'Moroccan Oil Hydrating Hair Spa',
    category: 'Keratin & Hair Spa',
    description: 'Deep infusion scalp massage, steam treatment, and argan oil restoration mask.',
    durationMinutes: 60,
    price: 1800,
    costPrice: 250,
    commissionRate: 15,
    isActive: true
  },
  {
    _id: 'srv_6',
    tenantId: 'tharo-demo',
    name: 'Hydra-Gloss Keratin Spa & Smoothing',
    category: 'Keratin & Hair Spa',
    description: 'Formaldehyde-free nano-keratin bonding, anti-frizz heat sealing, and mirror shine.',
    durationMinutes: 90,
    price: 3800,
    costPrice: 450,
    commissionRate: 20,
    isActive: true
  },
  {
    _id: 'srv_7',
    tenantId: 'tharo-demo',
    name: 'Hydra-Oxygen Glow Facial',
    category: 'Skin & Facials',
    description: 'Micro-dermabrasion exfoliation, hyaluronic serum infusion, and cold hammer therapy.',
    durationMinutes: 75,
    price: 2800,
    costPrice: 350,
    commissionRate: 20,
    isActive: true
  },
  {
    _id: 'srv_8',
    tenantId: 'tharo-demo',
    name: 'O3+ Vitamin-C Radiance Brightening Peel',
    category: 'Skin & Facials',
    description: 'Triple active AHA-BHA glow peel, derma cooling mask, and pigment lightening therapy.',
    durationMinutes: 60,
    price: 2200,
    costPrice: 280,
    commissionRate: 18,
    isActive: true
  },
  {
    _id: 'srv_9',
    tenantId: 'tharo-demo',
    name: 'Gel Polish & Russian Manicure',
    category: 'Nails & Manicure',
    description: 'Detailed cuticle cleanup, strengthening rubber base coat, and UV gel shine.',
    durationMinutes: 50,
    price: 1200,
    costPrice: 120,
    commissionRate: 15,
    isActive: true
  },
  {
    _id: 'srv_10',
    tenantId: 'tharo-demo',
    name: 'Aroma Spa Pedicure & Reflexology',
    category: 'Nails & Manicure',
    description: 'Dead sea salt soak, exfoliating scrub, heel buffing, and acupressure foot massage.',
    durationMinutes: 55,
    price: 1100,
    costPrice: 100,
    commissionRate: 15,
    isActive: true
  },
  {
    _id: 'srv_11',
    tenantId: 'tharo-demo',
    name: 'Beard Sculpt & Charcoal Steam',
    category: 'Bridal & Grooming',
    description: 'Straight razor outline, hot towel steam therapy, and organic beard oil treatment.',
    durationMinutes: 30,
    price: 550,
    costPrice: 40,
    commissionRate: 25,
    isActive: true
  },
  {
    _id: 'srv_12',
    tenantId: 'tharo-demo',
    name: 'Bridal HD Airbrush Makeup & Royal Hairdo',
    category: 'Bridal & Grooming',
    description: 'High-definition waterproof airbrush foundation, floral bridal hairdo, and lash extensions.',
    durationMinutes: 150,
    price: 6500,
    costPrice: 850,
    commissionRate: 25,
    isActive: true
  }
];

export const SalonServicesView: React.FC<SalonServicesViewProps> = ({
  tenant,
  isDarkMode,
  onBack
}) => {
  const [services, setServices] = useState<SalonService[]>(INITIAL_DEMO_SERVICES);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingService, setEditingService] = useState<SalonService | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    category: 'Haircuts & Styling',
    description: '',
    durationMinutes: 45,
    price: 850,
    commissionRate: 15,
    isActive: true
  });

  const fetchServices = async () => {
    setIsLoading(true);
    try {
      const res = await apiClient<{ services: SalonService[] }>('/api/salon/services');
      if (res && res.services && res.services.length > 0) {
        setServices(res.services);
      }
    } catch {
      // Fallback gracefully to demo services
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchServices();
  }, []);

  const handleOpenAdd = () => {
    setEditingService(null);
    setFormData({
      name: '',
      category: selectedCategory === 'All' ? 'Haircuts & Styling' : selectedCategory,
      description: '',
      durationMinutes: 45,
      price: 850,
      commissionRate: 15,
      isActive: true
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (srv: SalonService) => {
    setEditingService(srv);
    setFormData({
      name: srv.name,
      category: srv.category,
      description: srv.description || '',
      durationMinutes: srv.durationMinutes,
      price: srv.price,
      commissionRate: srv.commissionRate,
      isActive: srv.isActive
    });
    setIsModalOpen(true);
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) return;

    if (editingService) {
      // Update
      const updated = services.map(s =>
        s._id === editingService._id
          ? { ...s, ...formData }
          : s
      );
      setServices(updated);
      try {
        await apiClient(`/api/salon/services/${editingService._id}`, {
          method: 'PUT',
          body: JSON.stringify(formData)
        });
      } catch {
        // Updated in local state
      }
    } else {
      // Create new
      const newSrv: SalonService = {
        _id: `srv_${Date.now()}`,
        tenantId: tenant?.id || 'tharo-demo',
        ...formData
      };
      setServices([newSrv, ...services]);
      try {
        await apiClient('/api/salon/services', {
          method: 'POST',
          body: JSON.stringify(formData)
        });
      } catch {
        // Created in local state
      }
    }
    setIsModalOpen(false);
  };

  const handleDeleteService = async (id: string) => {
    if (confirm('Are you sure you want to remove this service from the catalog?')) {
      setServices(services.filter(s => s._id !== id));
      try {
        await apiClient(`/api/salon/services/${id}`, { method: 'DELETE' });
      } catch {
        // Deleted in local state
      }
    }
  };

  // Filtered Services
  const filteredServices = services.filter(srv => {
    const matchesCat = selectedCategory === 'All' || srv.category === selectedCategory;
    const matchesSearch =
      srv.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      srv.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (srv.description && srv.description.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesCat && matchesSearch;
  });

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      {/* ── TOOLBAR: SEARCH, CATEGORY PILLS & ACTION BUTTON (Clean, aligned, zero duplicate headers) ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Category Pills Bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-0.5 text-xs">
          {DEFAULT_CATEGORIES.map(cat => {
            const isSelected = selectedCategory === cat;
            const count =
              cat === 'All'
                ? services.length
                : services.filter(s => s.category === cat).length;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer shrink-0 ${
                  isSelected
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-2xs'
                    : 'bg-white dark:bg-[#0f172a] text-slate-600 dark:text-slate-400 border border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <span>{cat}</span>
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

        {/* Search & Action Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="relative flex-1 sm:w-60">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search treatments..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 focus:outline-none focus:border-teal-500 text-slate-800 dark:text-slate-200 shadow-2xs"
            />
          </div>

          <button
            type="button"
            onClick={fetchServices}
            className="p-1.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 transition cursor-pointer shrink-0 shadow-2xs"
            title="Refresh Service Catalog"
          >
            <RotateCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={handleOpenAdd}
            className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-2xs transition cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Add Service</span>
            <span className="sm:hidden">Add</span>
          </button>
        </div>
      </div>

      {/* ── UNIFORM SERVICES CARD GRID ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filteredServices.map(srv => {
          const stylistCommissionAmt = (srv.price * (srv.commissionRate / 100)).toFixed(0);
          return (
            <div
              key={srv._id}
              className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs hover:shadow-xs hover:border-teal-500/40 transition duration-200 flex flex-col justify-between group h-full min-h-[160px]"
            >
              {/* Card Header & Description */}
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <span className="text-[10px] font-bold text-teal-600 dark:text-teal-400 uppercase tracking-wider block">
                      {srv.category}
                    </span>
                    <h3
                      className="text-sm font-bold text-slate-900 dark:text-white truncate mt-0.5"
                      title={srv.name}
                    >
                      {srv.name}
                    </h3>
                  </div>

                  <div className="flex items-center gap-0.5 opacity-80 group-hover:opacity-100 transition shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(srv)}
                      className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                      title="Edit Service"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteService(srv._id)}
                      className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                      title="Delete Service"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed min-h-[34px]">
                  {srv.description || 'Professional customized treatment session with consultation and premium salon care.'}
                </p>
              </div>

              {/* Price & Duration Metric Footer (Horizontally Aligned Across Cards) */}
              <div className="pt-3 mt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 text-[11px] font-medium">
                  <Clock className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  <span>{srv.durationMinutes} mins</span>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <span className="text-[10px] text-slate-400 block leading-tight">
                      Stylist ({srv.commissionRate}%)
                    </span>
                    <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 font-mono">
                      ₹{stylistCommissionAmt}
                    </span>
                  </div>

                  <div className="text-base font-black text-slate-950 dark:text-white font-mono leading-none">
                    ₹{srv.price}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {filteredServices.length === 0 && (
        <div className="flex-1 flex flex-col items-center justify-center p-12 text-center bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs">
          <Scissors className="w-8 h-8 text-slate-400 mb-2" />
          <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300">
            No services found
          </h3>
          <p className="text-xs text-slate-400 mt-1 max-w-xs">
            No services matched "{searchQuery}" in category "{selectedCategory}".
          </p>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="mt-3 px-3.5 py-1.5 rounded-xl bg-teal-600 text-white font-bold text-xs flex items-center gap-1 shadow-2xs transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Service</span>
          </button>
        </div>
      )}

      {/* Add / Edit Service Modal (Responsive with max-height & overflow) */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white dark:bg-[#0f172a] rounded-3xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-teal-500/10 text-teal-600 flex items-center justify-center">
                  <Scissors className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                  {editingService ? 'Edit Service' : 'Add New Salon Service'}
                </h3>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveService} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Service Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Keratin Smooth Therapy"
                  value={formData.name}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500/30 text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Category *
                  </label>
                  <select
                    value={formData.category}
                    onChange={e => setFormData({ ...formData, category: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  >
                    {DEFAULT_CATEGORIES.filter(c => c !== 'All').map(cat => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Duration (Minutes) *
                  </label>
                  <input
                    type="number"
                    min={5}
                    step={5}
                    required
                    value={formData.durationMinutes}
                    onChange={e => setFormData({ ...formData, durationMinutes: parseInt(e.target.value) || 30 })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Price (₹ INR) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={50}
                    required
                    value={formData.price}
                    onChange={e => setFormData({ ...formData, price: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono font-bold"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Stylist Commission (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={formData.commissionRate}
                    onChange={e => setFormData({ ...formData, commissionRate: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Description / Treatment Notes
                </label>
                <textarea
                  rows={2}
                  placeholder="Includes consultation, deep wash, organic serum application..."
                  value={formData.description}
                  onChange={e => setFormData({ ...formData, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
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
                  {editingService ? 'Save Changes' : 'Create Service'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default SalonServicesView;
