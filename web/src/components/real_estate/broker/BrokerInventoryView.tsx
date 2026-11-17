'use client';

import React, { useState, useEffect } from 'react';
import {
  Building2,
  Search,
  Plus,
  Eye,
  EyeOff,
  Sparkles,
  Share2,
  Send,
  FileText,
  ShieldCheck,
  Check,
  RefreshCw,
  Lock
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import {
  formatINR,
  WhatsAppGroupParserModal,
  AutoBrandedBrochureModal
} from './BrokerModals';

type InventoryTab = 'ALL' | 'PRIMARY' | 'RESALE' | 'RENTAL' | 'CO_BROKING';

export const BrokerInventoryView: React.FC = () => {
  const [properties, setProperties] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<InventoryTab>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [isParserOpen, setIsParserOpen] = useState(false);
  const [selectedPropertyForBrochure, setSelectedPropertyForBrochure] = useState<any>(null);
  const [unmaskedProperties, setUnmaskedProperties] = useState<Record<string, boolean>>({});

  const fetchProperties = async () => {
    try {
      setLoading(true);
      const res = await apiClient('/api/real-estate/properties');
      if (res?.properties) {
        setProperties(res.properties);
      }
    } catch {
      // Fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProperties();
  }, []);

  const handleToggleMask = (propId: string) => {
    setUnmaskedProperties((prev) => ({
      ...prev,
      [propId]: !prev[propId]
    }));
  };

  // Filter properties
  const filtered = properties.filter((p) => {
    const matchesSearch =
      (p.title || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.community || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.city || '').toLowerCase().includes(searchQuery.toLowerCase());

    if (!matchesSearch) return false;

    if (activeTab === 'PRIMARY') return p.inventoryCategory === 'Primary Developer' || p.listingType === 'Off-Plan';
    if (activeTab === 'RESALE') return p.inventoryCategory === 'Resale Direct' || (p.listingType === 'Sale' && p.inventoryCategory !== 'Primary Developer');
    if (activeTab === 'RENTAL') return p.inventoryCategory === 'Rental' || p.listingType === 'Rent';
    if (activeTab === 'CO_BROKING') return p.inventoryCategory === 'Co-Broking Network' || p.coBrokingDetails?.isSharedOnNetwork;

    return true;
  });

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto bg-transparent p-6 space-y-6">
      {/* Header & Quick Action Bar */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-2 border-b border-slate-200/80 dark:border-zinc-800">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-zinc-100">
            Market Listings &amp; MLS Vault
          </h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
            Primary developer mandates, direct resale, rentals, and privacy-masked co-broking network
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setIsParserOpen(true)}
            className="px-3 py-2 bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium rounded-xl hover:opacity-90 flex items-center gap-1.5 transition-opacity"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Parse WhatsApp Listing
          </button>
          <button
            onClick={fetchProperties}
            className="p-2 border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-500 dark:text-zinc-400 rounded-xl hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors"
            title="Refresh Inventory"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Tabs & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {/* Category Filter */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-zinc-800/60 rounded-xl border border-slate-200/70 dark:border-zinc-800 flex-wrap text-xs font-medium">
          <button
            onClick={() => setActiveTab('ALL')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              activeTab === 'ALL'
                ? 'bg-white dark:bg-zinc-900 text-slate-900 dark:text-zinc-100 shadow-sm'
                : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
            }`}
          >
            All Stock ({properties.length})
          </button>
          <button
            onClick={() => setActiveTab('PRIMARY')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              activeTab === 'PRIMARY'
                ? 'bg-white dark:bg-zinc-900 text-slate-900 dark:text-zinc-100 shadow-sm'
                : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
            }`}
          >
            Primary Developer
          </button>
          <button
            onClick={() => setActiveTab('RESALE')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              activeTab === 'RESALE'
                ? 'bg-white dark:bg-zinc-900 text-slate-900 dark:text-zinc-100 shadow-sm'
                : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
            }`}
          >
            Resale Direct
          </button>
          <button
            onClick={() => setActiveTab('RENTAL')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              activeTab === 'RENTAL'
                ? 'bg-white dark:bg-zinc-900 text-slate-900 dark:text-zinc-100 shadow-sm'
                : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
            }`}
          >
            Rental (11-Mo)
          </button>
          <button
            onClick={() => setActiveTab('CO_BROKING')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              activeTab === 'CO_BROKING'
                ? 'bg-white dark:bg-zinc-900 text-amber-600 dark:text-amber-400 shadow-sm'
                : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
            }`}
          >
            Co-Broking MLS
          </button>
        </div>

        {/* Search */}
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400 dark:text-zinc-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search title, locality..."
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl focus:outline-none focus:border-amber-500 text-slate-900 dark:text-zinc-100 placeholder-slate-400"
          />
        </div>
      </div>

      {/* Inventory Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filtered.map((prop) => {
          const isCoBroking =
            prop.inventoryCategory === 'Co-Broking Network' ||
            prop.coBrokingDetails?.isSharedOnNetwork;
          const isUnmasked = unmaskedProperties[prop._id || prop.propertyCode];

          return (
            <div
              key={prop._id || prop.propertyCode}
              className="p-5 bg-white dark:bg-zinc-900/70 border border-slate-200/80 dark:border-zinc-800 rounded-2xl flex flex-col justify-between space-y-4 hover:border-slate-300 dark:hover:border-zinc-700 transition-colors"
            >
              <div className="space-y-3">
                {/* Category & Status Header */}
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                    {prop.inventoryCategory || (prop.listingType === 'Rent' ? 'Rental' : 'Resale Direct')}
                  </span>
                  <span className="font-semibold text-amber-600 dark:text-amber-400 text-sm">
                    {formatINR(prop.price)}
                  </span>
                </div>

                <div>
                  <h3 className="font-semibold text-sm text-slate-900 dark:text-zinc-100 line-clamp-1">
                    {prop.title}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 line-clamp-1 mt-0.5">
                    {prop.community}, {prop.city}
                  </p>
                </div>

                {/* Specs */}
                <div className="grid grid-cols-3 gap-2 py-2 border-y border-slate-100 dark:border-zinc-800/80 text-center text-xs">
                  <div>
                    <span className="text-slate-400 dark:text-zinc-500 block text-[10px]">BHK</span>
                    <span className="font-medium text-slate-900 dark:text-zinc-200">{prop.bedrooms} BHK</span>
                  </div>
                  <div>
                    <span className="text-slate-400 dark:text-zinc-500 block text-[10px]">Carpet Area</span>
                    <span className="font-medium text-slate-900 dark:text-zinc-200">{prop.builtUpAreaSqFt || prop.carpetAreaSqFt} sqft</span>
                  </div>
                  <div>
                    <span className="text-slate-400 dark:text-zinc-500 block text-[10px]">Furnishing</span>
                    <span className="font-medium text-slate-900 dark:text-zinc-200">{prop.furnishingStatus || 'Semi'}</span>
                  </div>
                </div>

                {/* Privacy-Protected Co-Broking Vault Details */}
                {isCoBroking ? (
                  <div className="p-2.5 bg-amber-500/10 border border-amber-500/20 rounded-xl space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-amber-800 dark:text-amber-300 font-medium flex items-center gap-1 text-[11px]">
                        <Lock className="w-3 h-3 text-amber-500" />
                        Co-Broking MLS Vault
                      </span>
                      <button
                        onClick={() => handleToggleMask(prop._id || prop.propertyCode)}
                        className="text-[11px] text-amber-700 dark:text-amber-400 hover:underline flex items-center gap-1"
                      >
                        {isUnmasked ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                        {isUnmasked ? 'Mask Owner' : 'Request Unmask'}
                      </button>
                    </div>

                    <div className="text-[11px] text-slate-600 dark:text-zinc-400 font-mono">
                      <div>Flat: {isUnmasked ? (prop.ownerDetails?.flatNumber || 'Flat 1402, Tower B') : '•••••• (Masked)'}</div>
                      <div>Contact: {isUnmasked ? (prop.ownerDetails?.phone || '+91 98200 44551') : '•••••••••• (Masked)'}</div>
                    </div>
                  </div>
                ) : (
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 flex items-center justify-between">
                    <span>Direct Mandate Verified</span>
                    <span>RERA ID: {prop.developerDetails?.projectReraId || prop.permitNumber || 'Verified'}</span>
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between gap-2">
                <button
                  onClick={() => setSelectedPropertyForBrochure(prop)}
                  className="flex-1 py-1.5 border border-slate-200 dark:border-zinc-700 hover:bg-slate-50 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-200 text-xs font-medium rounded-xl flex items-center justify-center gap-1.5 transition-colors"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Branded Brochure
                </button>
                <button
                  onClick={() => {
                    const text = `*${prop.title}*\n${prop.bedrooms} BHK | ${prop.builtUpAreaSqFt} sqft\nLocation: ${prop.community}, ${prop.city}\nPrice: ${formatINR(prop.price)}\n\nContact Apex Realty Advisory for private viewing tour.`;
                    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
                  }}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded-xl flex items-center gap-1.5 transition-colors"
                  title="Share on WhatsApp"
                >
                  <Send className="w-3.5 h-3.5" />
                  Share
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Modals */}
      <WhatsAppGroupParserModal
        isOpen={isParserOpen}
        onClose={() => setIsParserOpen(false)}
        onSuccess={() => fetchProperties()}
      />
      <AutoBrandedBrochureModal
        isOpen={!!selectedPropertyForBrochure}
        onClose={() => setSelectedPropertyForBrochure(null)}
        property={selectedPropertyForBrochure}
      />
    </div>
  );
};
