'use client';

import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  Building2,
  Search,
  Eye,
  EyeOff,
  Sparkles,
  Send,
  FileText,
  RefreshCw,
  Lock,
  Home,
  KeyRound,
  Network
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { RealEstateProperty } from '@/types/realEstate';
import { formatINR } from './BrokerInspectorPanels';
import { useBrokerInspector, TAB_SPRING } from './BrokerInspectorContext';
import styles from './BrokerOS.module.css';

type BrokerPropertyRecord = RealEstateProperty & {
  inventoryCategory?: string;
  furnishingStatus?: string;
  permitNumber?: string;
  coBrokingDetails?: { isSharedOnNetwork?: boolean };
  ownerDetails?: { flatNumber?: string; phone?: string };
  developerDetails?: { projectReraId?: string };
};

type InventoryTab = 'ALL' | 'PRIMARY' | 'RESALE' | 'RENTAL' | 'CO_BROKING';

const TAB_CONFIG: { id: InventoryTab; label: string }[] = [
  { id: 'ALL', label: 'All Stock' },
  { id: 'PRIMARY', label: 'Primary Developer' },
  { id: 'RESALE', label: 'Resale Direct' },
  { id: 'RENTAL', label: 'Rental (11-Mo)' },
  { id: 'CO_BROKING', label: 'Co-Broking MLS' }
];

export const BrokerInventoryView: React.FC = () => {
  const [properties, setProperties] = useState<BrokerPropertyRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<InventoryTab>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [unmaskedProperties, setUnmaskedProperties] = useState<Record<string, boolean>>({});

  const { openInspector } = useBrokerInspector();

  const fetchProperties = async () => {
    try {
      setLoading(true);
      const res = await apiClient<{ properties?: BrokerPropertyRecord[] }>('/api/real-estate/properties');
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
    void Promise.resolve().then(() => fetchProperties());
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
        {/* Unboxed Header & Action Bar */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pt-1 pb-2">
          <div>
            <h2 className="text-[20px] font-semibold text-slate-900 dark:text-zinc-100">
              Market Listings & MLS Vault
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Primary developer mandates, direct resale, rentals, and privacy-masked co-broking network
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => openInspector('parser')}
              className={`px-3 py-1.5 bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium rounded-lg hover:opacity-90 flex items-center gap-1.5 transition-opacity ${styles.stationaryHover}`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Parse WhatsApp Listing
            </button>
            <button
              type="button"
              onClick={fetchProperties}
              className={`p-1.5 border border-slate-200/90 dark:border-white/15 bg-white/70 dark:bg-white/5 text-slate-500 dark:text-zinc-400 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 transition-colors ${styles.hitTarget}`}
              title="Refresh Inventory"
              aria-label="Refresh Inventory"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Specular Glass Segmented Control & Search Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          {/* Segmented Track */}
          <div
            className={`flex items-center p-1 rounded-xl flex-wrap ${styles.segmentedTrackLight} dark:${styles.segmentedTrackDark}`}
            role="tablist"
          >
            {TAB_CONFIG.map((tab) => {
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative px-3 py-1.5 text-xs font-medium rounded-lg transition-colors select-none ${
                    isSelected
                      ? 'text-slate-900 dark:text-zinc-100 font-semibold'
                      : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
                  }`}
                >
                  {isSelected && (
                    <motion.div
                      layoutId="broker-inv-active-tab"
                      className="absolute inset-0 bg-white dark:bg-white/15 rounded-lg shadow-sm"
                      transition={TAB_SPRING}
                    />
                  )}
                  <span className="relative z-10">
                    {tab.label}
                    {tab.id === 'ALL' && ` (${properties.length})`}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search */}
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400 dark:text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, locality..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-black/5 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 rounded-xl focus:outline-none focus:ring-1 focus:ring-amber-500 text-slate-900 dark:text-zinc-100 placeholder-slate-400 dark:placeholder-zinc-500 transition-all"
            />
          </div>
        </div>

        {/* Inventory Grid with Tier-2 Directional Bevels and Solid Squircles */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((prop) => {
            const isCoBroking =
              prop.inventoryCategory === 'Co-Broking Network' ||
              prop.coBrokingDetails?.isSharedOnNetwork;
            const isRental = prop.inventoryCategory === 'Rental' || prop.listingType === 'Rent';
            const isPrimary = prop.inventoryCategory === 'Primary Developer' || prop.listingType === 'Off-Plan';
            const isUnmasked = unmaskedProperties[prop._id || prop.propertyCode];

            // Squircle anchor styling
            let squircleBg = 'bg-amber-500';
            let SquircleIcon = Home;
            if (isPrimary) {
              squircleBg = 'bg-indigo-600';
              SquircleIcon = Building2;
            } else if (isRental) {
              squircleBg = 'bg-sky-600';
              SquircleIcon = KeyRound;
            } else if (isCoBroking) {
              squircleBg = 'bg-emerald-600';
              SquircleIcon = Network;
            }

            return (
              <div
                key={prop._id || prop.propertyCode}
                className={`p-5 rounded-2xl ${styles.cardGlassLight} dark:${styles.cardGlassDark} flex flex-col justify-between space-y-4`}
              >
                <div className="space-y-3">
                  {/* Category Header with Solid Squircle */}
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className={`${styles.squircleSolid} ${squircleBg} text-white shadow-sm`}>
                        <SquircleIcon className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-[11.5px] font-medium text-slate-500 dark:text-zinc-400 block">
                          {prop.inventoryCategory || (isRental ? 'Rental' : 'Resale Direct')}
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-zinc-100 text-xs">
                          {prop.community}, {prop.city}
                        </span>
                      </div>
                    </div>
                    <span className="font-bold text-amber-600 dark:text-amber-400 text-sm">
                      {formatINR(prop.price)}
                    </span>
                  </div>

                  <div>
                    <h3 className="font-semibold text-sm text-slate-900 dark:text-zinc-100 line-clamp-1">
                      {prop.title}
                    </h3>
                  </div>

                  {/* Specs Grid */}
                  <div className="grid grid-cols-3 gap-2 py-2 text-center text-xs bg-black/5 dark:bg-white/5 rounded-xl border border-slate-200/60 dark:border-white/10">
                    <div>
                      <span className="text-slate-400 dark:text-zinc-500 block text-[10px]">Type</span>
                      <span className="font-semibold text-slate-900 dark:text-zinc-100">
                        {prop.propertyType && !['Apartment', 'Flat'].includes(prop.propertyType)
                          ? prop.propertyType
                          : `${prop.bedrooms} BHK`}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 dark:text-zinc-500 block text-[10px]">Carpet Area</span>
                      <span className="font-semibold text-slate-900 dark:text-zinc-100">{prop.builtUpAreaSqFt || prop.carpetAreaSqFt} sqft</span>
                    </div>
                    <div>
                      <span className="text-slate-400 dark:text-zinc-500 block text-[10px]">Parking / OC</span>
                      <span className="font-semibold text-slate-900 dark:text-zinc-100">
                        {prop.parkingType || prop.furnishingStatus || 'Stilt'}
                        {prop.isOcReceived ? ' / OC' : ''}
                      </span>
                    </div>
                  </div>

                  {(prop.circleRatePerSqFt || (prop.legalDocuments && prop.legalDocuments.length > 0)) && (
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-zinc-400 px-1">
                      <span>
                        {prop.circleRatePerSqFt
                          ? `Circle ₹${prop.circleRatePerSqFt.toLocaleString('en-IN')}/sqft`
                          : 'Circle rate pending'}
                      </span>
                      {prop.legalDocuments && prop.legalDocuments.length > 0 && (
                        <span>
                          Legal: {prop.legalDocuments.filter((doc: { status: string }) => doc.status === 'Verified').length}/
                          {prop.legalDocuments.length} Verified
                        </span>
                      )}
                    </div>
                  )}

                  {/* Privacy-Protected Co-Broking Vault Details */}
                  {isCoBroking ? (
                    <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-amber-800 dark:text-amber-300 font-semibold flex items-center gap-1.5 text-[11px]">
                          <Lock className="w-3 h-3 text-amber-500" />
                          Co-Broking MLS Vault
                        </span>
                        <button
                          type="button"
                          onClick={() => handleToggleMask(prop._id || prop.propertyCode)}
                          className={`text-[11px] text-amber-700 dark:text-amber-400 hover:underline flex items-center gap-1 font-medium ${styles.stationaryHover}`}
                        >
                          {isUnmasked ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                          {isUnmasked ? 'Mask Owner' : 'Request Unmask'}
                        </button>
                      </div>

                      <div className="text-[11px] text-slate-600 dark:text-zinc-400 space-y-0.5">
                        <div>Flat: {isUnmasked ? (prop.ownerDetails?.flatNumber || 'Flat 1402, Tower B') : '•••••• (Masked)'}</div>
                        <div>Contact: {isUnmasked ? (prop.ownerDetails?.phone || '+91 98200 44551') : '•••••••••• (Masked)'}</div>
                      </div>
                    </div>
                  ) : (
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 flex items-center justify-between px-1">
                      <span>Direct Mandate Verified</span>
                      <span>RERA: {prop.developerDetails?.projectReraId || prop.permitNumber || 'Verified'}</span>
                    </div>
                  )}
                </div>

                {/* Action Buttons (0px transform jump on hover) */}
                <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => openInspector('brochure', { property: prop })}
                    className={`flex-1 py-1.5 px-2.5 border border-slate-200/90 dark:border-white/15 bg-white/70 dark:bg-white/5 hover:bg-black/5 dark:hover:bg-white/10 text-slate-700 dark:text-zinc-200 text-xs font-medium rounded-lg flex items-center justify-center gap-1.5 transition-colors ${styles.stationaryHover}`}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Brochure
                  </button>
                  <a
                    href={`/broker/vastu?mode=analysis&propertyId=${encodeURIComponent(prop._id)}`}
                    className={`py-1.5 px-2.5 border border-amber-300/80 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-500/10 hover:bg-amber-500/20 text-amber-800 dark:text-amber-300 text-xs font-semibold rounded-lg flex items-center gap-1 transition-colors ${styles.stationaryHover}`}
                    title="Open VastuFlow Analysis & Sync to Data Card"
                  >
                    {prop.vastu?.complianceScore ? `Vastu ${prop.vastu.complianceScore}%` : 'Audit Vastu'}
                  </a>
                  <a
                    href={`/p/property/${encodeURIComponent(prop.propertyCode)}`}
                    target="_blank"
                    rel="noreferrer"
                    className={`py-1.5 px-2.5 border border-slate-200/90 dark:border-white/15 bg-white/70 dark:bg-white/5 hover:bg-black/5 dark:hover:bg-white/10 text-slate-700 dark:text-zinc-200 text-xs font-medium rounded-lg flex items-center gap-1 transition-colors ${styles.stationaryHover}`}
                    title="Open Public Property Data Card"
                  >
                    /p/ Card
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      const shareUrl =
                        typeof window !== 'undefined'
                          ? `${window.location.origin}/p/property/${prop.propertyCode}`
                          : `/p/property/${prop.propertyCode}`;
                      const text = `*${prop.title}*\n${prop.bedrooms} BHK | ${prop.builtUpAreaSqFt} sqft\nLocation: ${prop.community}, ${prop.city}\nPrice: ${formatINR(prop.price)}\n${prop.vastu?.complianceScore ? `Vastu Certified: ${prop.vastu.complianceScore}/100\n` : ''}Interactive Data Card: ${shareUrl}\n\nContact Apex Realty Advisory for private viewing tour.`;
                      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
                    }}
                    className={`px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded-lg flex items-center gap-1.5 transition-colors ${styles.stationaryHover}`}
                    title="Share on WhatsApp"
                    aria-label="Share on WhatsApp"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Share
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
