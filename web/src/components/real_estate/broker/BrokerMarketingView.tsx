'use client';

import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Building2,
  RefreshCw,
  Layers,
  Share2,
  FileText,
  Megaphone
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { formatINR } from './BrokerInspectorPanels';
import { useBrokerInspector } from './BrokerInspectorContext';
import styles from './BrokerOS.module.css';

export const BrokerMarketingView: React.FC = () => {
  const [properties, setProperties] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const { openInspector } = useBrokerInspector();

  const fetchProperties = async () => {
    try {
      setLoading(true);
      const res = await apiClient('/api/real-estate/properties');
      if (res?.properties) {
        setProperties(res.properties);
      }
    } catch {
      // Graceful fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProperties();
  }, []);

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
              Portals, Ads & White-Labeled Collateral
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Auto-branded brochures, 99acres and MagicBricks syndication, and Meta Click-to-WhatsApp ads
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openInspector('parser')}
              className={`px-3 py-1.5 bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium rounded-lg hover:opacity-90 flex items-center gap-1.5 transition-opacity ${styles.stationaryHover}`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Parse WhatsApp Message
            </button>
            <button
              type="button"
              onClick={fetchProperties}
              className={`p-1.5 border border-slate-200/90 dark:border-white/15 bg-white/70 dark:bg-white/5 text-slate-500 dark:text-zinc-400 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 transition-colors ${styles.hitTarget}`}
              title="Refresh"
              aria-label="Refresh"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Portal Syndication Dashboard Cards with Solid Squircles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className={`p-4 rounded-2xl ${styles.cardGlassLight} dark:${styles.cardGlassDark} space-y-3`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">99acres Syndication</span>
              <div className={`${styles.squircleSolid} bg-indigo-600 text-white shadow-sm shadow-indigo-600/25`}>
                <Layers className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-2xl font-bold text-slate-900 dark:text-zinc-100">
                {properties.filter((p) => p.portalSyndication?.ninetyNineAcres).length} Listings Live
              </div>
              <div className="text-[11.5px] text-emerald-600 dark:text-emerald-400 font-semibold mt-1">
                Synced from Broker Mandate Vault
              </div>
            </div>
          </div>

          <div className={`p-4 rounded-2xl ${styles.cardGlassLight} dark:${styles.cardGlassDark} space-y-3`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">MagicBricks</span>
              <div className={`${styles.squircleSolid} bg-amber-500 text-white shadow-sm shadow-amber-500/25`}>
                <Building2 className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-2xl font-bold text-slate-900 dark:text-zinc-100">
                {properties.filter((p) => p.portalSyndication?.magicBricks).length} Listings Live
              </div>
              <div className="text-[11.5px] text-emerald-600 dark:text-emerald-400 font-semibold mt-1">
                Active portal syndication feed
              </div>
            </div>
          </div>

          <div className={`p-4 rounded-2xl ${styles.cardGlassLight} dark:${styles.cardGlassDark} space-y-3`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">Meta Click-to-WhatsApp</span>
              <div className={`${styles.squircleSolid} bg-sky-600 text-white shadow-sm shadow-sky-600/25`}>
                <Megaphone className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-2xl font-bold text-slate-900 dark:text-zinc-100">
                ₹185 CPL
              </div>
              <div className="text-[11.5px] text-slate-500 dark:text-zinc-400 mt-1">
                Direct WhatsApp Flow Bookings
              </div>
            </div>
          </div>

          <div className={`p-4 rounded-2xl ${styles.cardGlassLight} dark:${styles.cardGlassDark} space-y-3`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">Auto-Branded PDFs</span>
              <div className={`${styles.squircleSolid} bg-emerald-600 text-white shadow-sm shadow-emerald-600/25`}>
                <FileText className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-2xl font-bold text-slate-900 dark:text-zinc-100">
                1-Tap Ready
              </div>
              <div className="text-[11.5px] text-slate-500 dark:text-zinc-400 mt-1">
                Builder direct numbers masked
              </div>
            </div>
          </div>
        </div>

        {/* Auto-Branded Collateral Stamping Studio */}
        <div className={`p-5 rounded-2xl space-y-4 ${styles.cardGlassLight} dark:${styles.cardGlassDark}`}>
          <div>
            <h3 className="font-semibold text-sm text-slate-900 dark:text-zinc-100">
              White-Labeled Property Collateral Studio
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Strips developer phone numbers and stamps your brokerage branding onto brochures before WhatsApp sharing
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {properties.slice(0, 6).map((prop) => (
              <div
                key={prop._id || prop.propertyCode}
                className="p-4 bg-black/5 dark:bg-white/5 border border-slate-200/60 dark:border-white/10 rounded-xl space-y-3 text-xs flex flex-col justify-between"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-slate-500 dark:text-zinc-400">{prop.community}, {prop.city}</span>
                    <span className="font-bold text-amber-600 dark:text-amber-400">{formatINR(prop.price)}</span>
                  </div>
                  <h4 className="font-semibold text-slate-900 dark:text-zinc-100 line-clamp-1 text-xs">
                    {prop.title}
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    {prop.bedrooms} BHK · {prop.builtUpAreaSqFt} sqft · RERA {prop.permitNumber || 'Verified'}
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-200/60 dark:border-white/10 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => openInspector('brochure', { property: prop })}
                    className={`flex-1 py-1.5 bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-medium text-xs rounded-lg hover:opacity-90 flex items-center justify-center gap-1.5 transition-opacity ${styles.stationaryHover}`}
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    Generate Branded Flyer
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
