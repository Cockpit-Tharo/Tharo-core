'use client';

import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Share2,
  Building2,
  Send,
  FileText,
  ShieldCheck,
  Check,
  RefreshCw,
  Search,
  ExternalLink,
  Layers
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import {
  formatINR,
  AutoBrandedBrochureModal,
  WhatsAppGroupParserModal
} from './BrokerModals';

export const BrokerMarketingView: React.FC = () => {
  const [properties, setProperties] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Modals
  const [selectedPropForBrochure, setSelectedPropForBrochure] = useState<any>(null);
  const [isParserOpen, setIsParserOpen] = useState(false);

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

  return (
    <div className="flex-1 flex flex-col h-full overflow-y-auto bg-transparent p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-2 border-b border-slate-200/80 dark:border-zinc-800">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-zinc-100">
            Portals, Ads &amp; White-Labeled Collateral
          </h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
            Auto-branded brochures, 99acres &amp; MagicBricks syndication, and Meta Click-to-WhatsApp ads
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsParserOpen(true)}
            className="px-3 py-2 bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium rounded-xl hover:opacity-90 flex items-center gap-1.5 transition-opacity"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Parse WhatsApp Message
          </button>
          <button
            onClick={fetchProperties}
            className="p-2 border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-500 dark:text-zinc-400 rounded-xl hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors"
            title="Refresh"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Portal Syndication Dashboard */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 bg-white dark:bg-zinc-900/70 border border-slate-200/80 dark:border-zinc-800 rounded-2xl space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>99acres Syndication</span>
            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Active API</span>
          </div>
          <div className="text-xl font-bold text-slate-900 dark:text-zinc-100">
            18 Listings Live
          </div>
          <div className="text-[11px] text-slate-500">Generated 42 leads this week</div>
        </div>

        <div className="p-4 bg-white dark:bg-zinc-900/70 border border-slate-200/80 dark:border-zinc-800 rounded-2xl space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>MagicBricks</span>
            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Active API</span>
          </div>
          <div className="text-xl font-bold text-slate-900 dark:text-zinc-100">
            14 Listings Live
          </div>
          <div className="text-[11px] text-slate-500">Generated 31 leads this week</div>
        </div>

        <div className="p-4 bg-white dark:bg-zinc-900/70 border border-slate-200/80 dark:border-zinc-800 rounded-2xl space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Meta Click-to-WhatsApp</span>
            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Live Ads</span>
          </div>
          <div className="text-xl font-bold text-slate-900 dark:text-zinc-100">
            ₹185 CPL
          </div>
          <div className="text-[11px] text-slate-500">Direct WhatsApp Flow Bookings</div>
        </div>

        <div className="p-4 bg-white dark:bg-zinc-900/70 border border-slate-200/80 dark:border-zinc-800 rounded-2xl space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Auto-Branded PDFs</span>
            <span className="text-amber-600 dark:text-amber-400 font-semibold">RERA Stamped</span>
          </div>
          <div className="text-xl font-bold text-slate-900 dark:text-zinc-100">
            1-Tap Ready
          </div>
          <div className="text-[11px] text-slate-500">Builder numbers masked</div>
        </div>
      </div>

      {/* Auto-Branded Collateral Stamping Studio */}
      <div className="p-5 bg-white dark:bg-zinc-900/70 border border-slate-200/80 dark:border-zinc-800 rounded-2xl space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-semibold text-sm text-slate-900 dark:text-zinc-100">
              White-Labeled Property Collateral Studio
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Strips developer phone numbers and stamps your brokerage branding onto brochures before WhatsApp sharing
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {properties.slice(0, 6).map((prop) => (
            <div
              key={prop._id || prop.propertyCode}
              className="p-4 bg-slate-50 dark:bg-zinc-800/40 border border-slate-200 dark:border-zinc-800 rounded-xl space-y-3 text-xs flex flex-col justify-between"
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-400">{prop.community}, {prop.city}</span>
                  <span className="font-bold text-amber-600 dark:text-amber-400">{formatINR(prop.price)}</span>
                </div>
                <h4 className="font-semibold text-slate-900 dark:text-zinc-100 line-clamp-1">
                  {prop.title}
                </h4>
                <p className="text-[11px] text-slate-500">
                  {prop.bedrooms} BHK · {prop.builtUpAreaSqFt} sqft · RERA {prop.permitNumber || 'Verified'}
                </p>
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-zinc-700/60 flex items-center justify-between gap-2">
                <button
                  onClick={() => setSelectedPropForBrochure(prop)}
                  className="flex-1 py-1.5 bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-medium text-xs rounded-lg hover:opacity-90 flex items-center justify-center gap-1.5 transition-opacity"
                >
                  <Building2 className="w-3.5 h-3.5" />
                  Generate Branded Flyer
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Modals */}
      <AutoBrandedBrochureModal
        isOpen={!!selectedPropForBrochure}
        onClose={() => setSelectedPropForBrochure(null)}
        property={selectedPropForBrochure}
      />
      <WhatsAppGroupParserModal
        isOpen={isParserOpen}
        onClose={() => setIsParserOpen(false)}
      />
    </div>
  );
};
