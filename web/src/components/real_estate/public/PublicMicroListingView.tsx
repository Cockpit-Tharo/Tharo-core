'use client';

import React, { useState, useEffect } from 'react';
import {
  Building2,
  MapPin,
  Compass,
  Maximize2,
  Calendar,
  Phone,
  MessageCircle,
  Share2,
  Heart,
  ShieldCheck,
  CheckCircle2,
  Layers,
  Sparkles,
  ArrowRight,
  TrendingDown,
  Navigation,
  Eye,
  Check,
  X,
  ChevronLeft,
  ChevronRight,
  Info,
  Car,
  Clock,
  ExternalLink,
  Award,
  Flame,
  CheckCircle,
  Zap,
  Grid
} from 'lucide-react';
import { RealEstateUnit, RealEstateProject } from '@/types/realEstate';

interface PublicMicroListingViewProps {
  unitIdOrSlug: string;
  targetType?: 'unit' | 'property';
}

export const PublicMicroListingView: React.FC<PublicMicroListingViewProps> = ({
  unitIdOrSlug,
  targetType = 'unit'
}) => {
  const [data, setData] = useState<{
    unit: RealEstateUnit;
    project: RealEstateProject;
    similarUnits?: RealEstateUnit[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Gallery State
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [isFloorPlanZoomed, setIsFloorPlanZoomed] = useState(false);

  // Interaction State
  const [isSaved, setIsSaved] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Site Visit Booking Form
  const [visitName, setVisitName] = useState('');
  const [visitPhone, setVisitPhone] = useState('');
  const [visitDate, setVisitDate] = useState(() =>
    new Date(Date.now() + 86400000).toISOString().split('T')[0]
  );
  const [visitTime, setVisitTime] = useState('11:00 AM - 12:30 PM');
  const [needCab, setNeedCab] = useState(true);
  const [isSubmittingVisit, setIsSubmittingVisit] = useState(false);
  const [visitSuccess, setVisitSuccess] = useState(false);

  useEffect(() => {
    const fetchUnit = async () => {
      try {
        setLoading(true);
        setError(null);
        const endpoint =
          targetType === 'property'
            ? `/api/real-estate/public/properties/${unitIdOrSlug}`
            : `/api/real-estate/public/units/${unitIdOrSlug}`;
        const res = await fetch(endpoint);
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.error || 'Failed to load micro-listing');
        }
        setData(json);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Micro-listing not available');
      } finally {
        setLoading(false);
      }
    };

    if (unitIdOrSlug) {
      fetchUnit();
    }
  }, [unitIdOrSlug, targetType]);

  const handleCopyLink = () => {
    if (typeof window !== 'undefined') {
      navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  const handleScheduleVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visitPhone || !visitName) {
      alert('Please provide your name and phone number to schedule the private tour.');
      return;
    }

    try {
      setIsSubmittingVisit(true);
      const inquireUrl =
        targetType === 'property'
          ? `/api/real-estate/public/properties/${unitIdOrSlug}/inquire`
          : `/api/real-estate/public/units/${unitIdOrSlug}/inquire`;
      const res = await fetch(inquireUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: visitName,
          phone: visitPhone,
          type: 'site_visit',
          preferredDate: visitDate,
          preferredTime: visitTime,
          message: `Scheduled private site tour for Unit ${data?.unit.unitNumber}. Chauffeur requested: ${needCab ? 'Yes' : 'No'}`
        })
      });
      const resJson = await res.json();
      if (resJson.success) {
        setVisitSuccess(true);
      }
    } catch (err: unknown) {
      alert('Could not schedule site visit: ' + (err instanceof Error ? err.message : 'Unknown error'));
    } finally {
      setIsSubmittingVisit(false);
    }
  };

  const handleDirectWhatsApp = () => {
    if (!data) return;
    const phone = (data.unit.salesContact?.agentPhone || '+919876588001').replace(/\D/g, '');
    const currentUrl = typeof window !== 'undefined' ? window.location.href : '';
    const message = encodeURIComponent(
      `Hello ${data.unit.salesContact?.agentName || 'Team'}, I am interested in viewing Unit ${data.unit.unitNumber} (${data.unit.unitType}) at ${data.unit.projectName}. Please share available inspection slots and all-inclusive cost breakdown:\n${currentUrl}`
    );
    window.open(`https://wa.me/${phone}?text=${message}`, '_blank');
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-slate-50 dark:bg-[#070b14]">
        <div className="w-12 h-12 border-4 border-rose-500 border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-sm font-semibold tracking-wide text-slate-600 dark:text-slate-400">
          Loading verified unit micro-listing...
        </p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center bg-slate-50 dark:bg-[#070b14]">
        <Building2 className="w-12 h-12 text-slate-400 mb-3" />
        <h2 className="text-xl font-bold text-slate-800 dark:text-white mb-1">
          Unit Micro-Listing Unavailable
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mb-6">
          {error || 'This property link may have expired or is currently being updated by the developer sales team.'}
        </p>
        <button
          onClick={() => window.location.reload()}
          className="px-4 py-2 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-sm font-semibold"
        >
          Try Refreshing
        </button>
      </div>
    );
  }

  const { unit, project, similarUnits = [] } = data;

  const allPhotos = [
    unit.assets?.heroImage || 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80',
    ...(unit.assets?.galleryImages || []),
    ...(project.masterAssets?.sitePhotos || [])
  ].filter(Boolean);

  const formattedPrice =
    unit.currency === 'AED'
      ? `AED ${(unit.totalAgreementValue / 1000000).toFixed(2)}M`
      : `₹ ${(unit.totalAgreementValue / 10000000).toFixed(2)} Cr`;

  return (
    <div className="min-h-screen bg-white dark:bg-[#090d16] text-slate-900 dark:text-slate-100 font-sans pb-24 md:pb-12">
      {/* ── TOP HEADER ── */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#0f172a]/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 px-4 sm:px-8 py-3.5">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-rose-500 text-white flex items-center justify-center font-bold text-base shadow-xs shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm tracking-tight text-slate-900 dark:text-white truncate">
                  {project.name}
                </span>
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-800/80">
                  <ShieldCheck className="w-3 h-3" />
                  RERA Verified
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate flex items-center gap-1">
                <MapPin className="w-3 h-3 shrink-0" />
                {project.location}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setIsShareModalOpen(true)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 transition cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Share</span>
            </button>
            <button
              onClick={() => setIsSaved(!isSaved)}
              className={`p-2 rounded-xl border text-xs transition cursor-pointer ${
                isSaved
                  ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 text-rose-500'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${isSaved ? 'fill-rose-500' : ''}`} />
            </button>
            <button
              onClick={handleDirectWhatsApp}
              className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs transition cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Chat on WhatsApp</span>
            </button>
          </div>
        </div>
      </header>

      {/* ── MAIN CONTENT CONTAINER ── */}
      <main className="max-w-7xl mx-auto px-4 sm:px-8 pt-6">
        {/* Title Bar */}
        <div className="mb-4">
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <span className="px-2.5 py-0.5 rounded-lg text-xs font-bold bg-slate-900 text-white dark:bg-white dark:text-slate-900">
              Unit {unit.unitNumber}
            </span>
            <span className="px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border border-rose-200/80 dark:border-rose-800/80">
              {unit.unitType}
            </span>
            <span className="px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border border-blue-200/80 dark:border-blue-800/80">
              {unit.tower} · Floor {unit.floor}
            </span>
            {unit.vastu?.isCompliant && (
              <span className="px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-200/80 dark:border-amber-800/80 flex items-center gap-1">
                <Compass className="w-3 h-3" />
                {unit.vastu.complianceScore}% Vastu Compliant
              </span>
            )}
            <span className="px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-800/80">
              {unit.status}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {unit.unitType} Luxury Residence with {unit.facing}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {project.name} · {unit.tower} · {project.location} · RERA #{project.reraNumber}
          </p>
        </div>

        {/* ── AIRBNB 5-PHOTO MASONRY HERO GRID ── */}
        <section className="relative rounded-2xl overflow-hidden mb-8 border border-slate-200 dark:border-slate-800 shadow-sm bg-slate-100 dark:bg-slate-900">
          <div className="grid grid-cols-1 md:grid-cols-4 md:grid-rows-2 gap-2 h-[340px] sm:h-[420px] md:h-[480px]">
            {/* Primary Hero (Col span 2, Row span 2) */}
            <div
              onClick={() => {
                setActivePhotoIndex(0);
                setIsGalleryOpen(true);
              }}
              className="md:col-span-2 md:row-span-2 relative cursor-pointer group overflow-hidden"
            >
              <img
                src={allPhotos[0]}
                alt={unit.unitNumber}
                className="w-full h-full object-cover transition duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-black/10 group-hover:bg-black/0 transition" />
            </div>

            {/* Photo 2 */}
            <div
              onClick={() => {
                setActivePhotoIndex(1);
                setIsGalleryOpen(true);
              }}
              className="hidden md:block relative cursor-pointer group overflow-hidden"
            >
              <img
                src={allPhotos[1] || allPhotos[0]}
                alt="Interior"
                className="w-full h-full object-cover transition duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-black/10 group-hover:bg-black/0 transition" />
            </div>

            {/* Photo 3 */}
            <div
              onClick={() => {
                setActivePhotoIndex(2);
                setIsGalleryOpen(true);
              }}
              className="hidden md:block relative cursor-pointer group overflow-hidden"
            >
              <img
                src={allPhotos[2] || allPhotos[0]}
                alt="Balcony View"
                className="w-full h-full object-cover transition duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-black/10 group-hover:bg-black/0 transition" />
            </div>

            {/* Photo 4 */}
            <div
              onClick={() => {
                setActivePhotoIndex(3);
                setIsGalleryOpen(true);
              }}
              className="hidden md:block relative cursor-pointer group overflow-hidden"
            >
              <img
                src={allPhotos[3] || allPhotos[0]}
                alt="Amenities"
                className="w-full h-full object-cover transition duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-black/10 group-hover:bg-black/0 transition" />
            </div>

            {/* Photo 5 */}
            <div
              onClick={() => {
                setActivePhotoIndex(4);
                setIsGalleryOpen(true);
              }}
              className="hidden md:block relative cursor-pointer group overflow-hidden"
            >
              <img
                src={allPhotos[4] || allPhotos[0]}
                alt="Facade"
                className="w-full h-full object-cover transition duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-black/10 group-hover:bg-black/0 transition" />
            </div>
          </div>

          {/* Show All Photos Button */}
          <button
            onClick={() => setIsGalleryOpen(true)}
            className="absolute bottom-4 right-4 px-3.5 py-2 rounded-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white shadow-md hover:bg-white dark:hover:bg-slate-800 transition flex items-center gap-2 cursor-pointer"
          >
            <Grid className="w-4 h-4" />
            <span>Show all {allPhotos.length} photos</span>
          </button>
        </section>

        {/* ── QUICK SNAPSHOT METRIC BAR ── */}
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-8">
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800/80">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
              Configuration
            </span>
            <span className="text-base font-extrabold text-slate-900 dark:text-white">
              {unit.unitType}
            </span>
            <span className="text-[10px] text-slate-400 block">3 Baths · Balcony</span>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800/80">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
              Usable Carpet Area
            </span>
            <span className="text-base font-extrabold text-slate-900 dark:text-white">
              {unit.carpetAreaSqFt.toLocaleString()} sq.ft
            </span>
            <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium block">
              RERA Carpet 100%
            </span>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800/80">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
              Floor Elevation
            </span>
            <span className="text-base font-extrabold text-slate-900 dark:text-white">
              Floor {unit.floor}
            </span>
            <span className="text-[10px] text-slate-400 block">{unit.tower} Vantage</span>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800/80">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
              Vastu Energy
            </span>
            <span className="text-base font-extrabold text-amber-600 dark:text-amber-400">
              {unit.vastu?.complianceScore || 95}% Grade A
            </span>
            <span className="text-[10px] text-slate-400 block truncate">
              {unit.vastu?.entranceFacing || 'East Facing'}
            </span>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800/80">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
              Horizon Facing
            </span>
            <span className="text-base font-extrabold text-slate-900 dark:text-white truncate block">
              {unit.facing}
            </span>
            <span className="text-[10px] text-slate-400 block">Natural Daylight</span>
          </div>

          <div className="p-3.5 rounded-2xl bg-rose-50/70 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-900/60">
            <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 block">
              Verified Price
            </span>
            <span className="text-base font-black text-rose-600 dark:text-rose-400">
              {formattedPrice}
            </span>
            <span className="text-[10px] text-rose-500/80 block">All-Inclusive Agreement</span>
          </div>
        </section>

        {/* ── 2-COLUMN SPLIT: LEFT CONTENT & RIGHT AIRBNB RESERVATION CARD ── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* ── LEFT COLUMN (2 COLS) ── */}
          <div className="lg:col-span-2 space-y-10">
            {/* Host / Developer Signature Banner */}
            <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <img
                  src={
                    unit.salesContact?.agentAvatar ||
                    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80'
                  }
                  alt="Sales Director"
                  className="w-12 h-12 rounded-full object-cover border-2 border-white dark:border-slate-800 shadow-xs"
                />
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    Presented by {unit.salesContact?.agentName || 'Vikram Singhania'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {unit.salesContact?.agentTitle || 'Direct Developer Sales Director'} · Verified Listing
                  </p>
                </div>
              </div>

              <button
                onClick={handleDirectWhatsApp}
                className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                Contact
              </button>
            </div>

            {/* Architectural Highlights */}
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-rose-500" />
                Unit Architectural Highlights
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
                    <CheckCircle className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-bold text-xs text-slate-900 dark:text-white">
                      Zero Negative Angular Cuts
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      100% rectilinear geometry maximizing usable carpet and positive energy flow.
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
                    <Eye className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-bold text-xs text-slate-900 dark:text-white">
                      Unobstructed Horizon
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {unit.scenicViews?.[0] || 'Sunset vistas across coastal and city horizon.'}
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400">
                    <TrendingDown className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-bold text-xs text-slate-900 dark:text-white">
                      Zero Direct Noise Resonance
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Acoustic glass envelope with insulated buffer zone above ground street decibels.
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400">
                    <Zap className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-bold text-xs text-slate-900 dark:text-white">
                      82% Carpet Efficiency
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Minimal corridor waste delivering 6% higher usable area than market average.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* ── INTERACTIVE FLOOR PLAN & ARCHITECTURAL SPECS ── */}
            <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="flex items-center justify-between gap-4 mb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Layers className="w-4 h-4 text-blue-500" />
                    Verified Architectural Floor Plan
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    RERA Approved Blueprint for Unit {unit.unitNumber} ({unit.unitType})
                  </p>
                </div>

                <button
                  onClick={() => setIsFloorPlanZoomed(true)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  Zoom Blueprint
                </button>
              </div>

              {/* Floor Plan Image Box */}
              <div
                onClick={() => setIsFloorPlanZoomed(true)}
                className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2 cursor-pointer group mb-6"
              >
                <img
                  src={
                    unit.assets?.floorPlanUrl ||
                    'https://images.unsplash.com/photo-1600585152220-90363fe7e115?auto=format&fit=crop&w=1200&q=80'
                  }
                  alt="Architectural Floor Plan"
                  className="w-full h-64 sm:h-80 object-contain mx-auto transition duration-300 group-hover:scale-102"
                />
                <div className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/10 flex items-center justify-center transition">
                  <span className="opacity-0 group-hover:opacity-100 px-3 py-1.5 rounded-xl bg-slate-900/80 text-white text-xs font-semibold backdrop-blur-sm transition">
                    Click to Inspect Blueprint in Fullscreen
                  </span>
                </div>
              </div>

              {/* Dimension Specs Table */}
              <h3 className="font-bold text-xs uppercase tracking-wider text-slate-400 mb-3">
                Space Dimension & Material Specifications
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 pb-2">
                      <th className="pb-2 font-semibold">Living Space</th>
                      <th className="pb-2 font-semibold">Dimensions</th>
                      <th className="pb-2 font-semibold">Flooring Finish</th>
                      <th className="pb-2 font-semibold">Fittings & Glazing</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {(unit.assets?.architecturalSpecs && unit.assets.architecturalSpecs.length > 0
                      ? unit.assets.architecturalSpecs
                      : [
                          {
                            spaceName: 'Grand Living & Dining Room',
                            dimensions: '24\'6" x 15\'2"',
                            flooring: 'Italian Botticino Marble',
                            fixtures: 'Acoustic Soundproof Glass'
                          },
                          {
                            spaceName: 'Master Bedroom Suite',
                            dimensions: '17\'0" x 14\'4"',
                            flooring: 'Engineered Oak Hardwood',
                            fixtures: 'Walk-in Wardrobe Corridor'
                          },
                          {
                            spaceName: 'En-suite Master Spa Bathroom',
                            dimensions: '12\'0" x 9\'6"',
                            flooring: 'Statuary White Marble',
                            fixtures: 'Hansgrohe & Duravit Fittings'
                          },
                          {
                            spaceName: 'Gourmet Chef Kitchen',
                            dimensions: '13\'4" x 10\'2"',
                            flooring: 'Anti-Skid Quartz Stone',
                            fixtures: 'Poggenpohl Modular Cabinetry'
                          },
                          {
                            spaceName: 'Sunset Balcony Deck',
                            dimensions: '18\'0" x 6\'6"',
                            flooring: 'Teakwood Composite',
                            fixtures: 'Frameless Glass Balustrade'
                          }
                        ]
                    ).map((spec, i) => (
                      <tr key={i} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 font-bold text-slate-900 dark:text-white">
                          {spec.spaceName}
                        </td>
                        <td className="py-2.5 text-slate-600 dark:text-slate-300 font-mono">
                          {spec.dimensions}
                        </td>
                        <td className="py-2.5 text-slate-600 dark:text-slate-300">
                          {spec.flooring}
                        </td>
                        <td className="py-2.5 text-slate-500 dark:text-slate-400">
                          {spec.fixtures || 'Standard Premium'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* ── VASTU SHASTRA COMPLIANCE SECTION ── */}
            {unit.vastu && (
              <div
                data-testid="public-vastu-data-card"
                className="p-6 rounded-2xl border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/30 dark:bg-amber-950/20"
              >
                <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <Compass className="w-4 h-4 text-amber-500" />
                        Vastu Shastra Certified Orientation
                      </h2>
                      {unit.vastu.grade && (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/70">
                          {unit.vastu.grade}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Deterministic 16-zone geometry, directional flow &amp; life-goal support index
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {typeof (unit.vastu.harmoniousZones ?? unit.vastu.harmoniousZoneCount) === 'number' &&
                      typeof (unit.vastu.totalZones ?? unit.vastu.totalZoneCount) === 'number' && (
                        <div className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-amber-900/50 text-xs font-semibold text-slate-700 dark:text-slate-200">
                          {unit.vastu.harmoniousZones ?? unit.vastu.harmoniousZoneCount}/
                          {unit.vastu.totalZones ?? unit.vastu.totalZoneCount} Zones Harmonious
                        </div>
                      )}
                    <div className="px-3.5 py-1.5 rounded-xl bg-amber-500 text-white font-extrabold text-xs shadow-xs">
                      {unit.vastu.complianceScore}/100 Rating
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-700 dark:text-slate-300 mb-4 leading-relaxed">
                  {unit.vastu.summary}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
                  <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-amber-200/60 dark:border-amber-900/40">
                    <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">
                      Main Entrance
                    </span>
                    <span className="font-bold text-xs text-slate-900 dark:text-white block mt-0.5">
                      {unit.vastu.entranceFacing}
                    </span>
                  </div>

                  <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-amber-200/60 dark:border-amber-900/40">
                    <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">
                      Kitchen Placement
                    </span>
                    <span className="font-bold text-xs text-slate-900 dark:text-white block mt-0.5">
                      {unit.vastu.kitchenPlacement}
                    </span>
                  </div>

                  <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-amber-200/60 dark:border-amber-900/40">
                    <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">
                      Master Bedroom
                    </span>
                    <span className="font-bold text-xs text-slate-900 dark:text-white block mt-0.5">
                      {unit.vastu.masterBedroomPlacement}
                    </span>
                  </div>
                </div>

                {Array.isArray(unit.vastu.lifeBenefits) && unit.vastu.lifeBenefits.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                    {unit.vastu.lifeBenefits.map((pillar, idx) => (
                      <div
                        key={pillar.id || idx}
                        className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-amber-200/60 dark:border-amber-900/40"
                      >
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            {pillar.label || pillar.pillar}
                          </span>
                          <span className="text-[11px] font-extrabold text-emerald-700 dark:text-emerald-400">
                            {pillar.supportScore}% · {pillar.complianceBadge || pillar.badge}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mb-1.5">
                          <div
                            className="h-full rounded-full bg-emerald-500"
                            style={{ width: `${Math.min(100, Math.max(0, pillar.supportScore))}%` }}
                          />
                        </div>
                        {pillar.highlights?.[0] && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                            {pillar.highlights[0]}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-amber-200/60 dark:border-amber-900/40 text-[11px]">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    Central Brahmasthan:{' '}
                    <span className="text-emerald-700 dark:text-emerald-400">
                      {unit.vastu.brahmasthanOpen === false
                        ? 'Active Balanced Hub'
                        : 'Open & Unobstructed Energy Flow'}
                    </span>
                  </span>
                  {Array.isArray(unit.vastu.roomAlignments) && unit.vastu.roomAlignments.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {unit.vastu.roomAlignments.slice(0, 4).map((rm, rIdx) => (
                        <span
                          key={rIdx}
                          className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-amber-200/70 dark:border-amber-900/40 text-[10px] font-medium text-slate-700 dark:text-slate-300"
                        >
                          {rm.room} ({rm.zone}) · {rm.alignmentLabel}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ── LOCATION & PROXIMITY MATRIX ── */}
            <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-1 flex items-center gap-2">
                <Navigation className="w-4 h-4 text-emerald-500" />
                Transit & Proximity Matrix
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                Verified commute distance from {project.name}
              </p>

              {/* Environmental Context Banner */}
              {project.environmentalContext && (
                <div className="p-3.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-800/40 mb-4 text-xs">
                  <div className="flex flex-wrap items-center gap-4">
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block text-[10px]">
                        Microclimate Air Quality
                      </span>
                      <span className="font-bold text-emerald-700 dark:text-emerald-400">
                        {project.environmentalContext.airQualityIndex || 'AQI 58 · Air-Purified'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block text-[10px]">
                        Water Bodies Proximity
                      </span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {project.environmentalContext.waterBodiesDistance || '1.2 km'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block text-[10px]">
                        Natural Views
                      </span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {project.environmentalContext.naturalViews?.join(', ')}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Proximity Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                {(project.proximityMatrix && project.proximityMatrix.length > 0
                  ? project.proximityMatrix
                  : [
                      { category: 'Transit', name: 'Underground Metro Line', distance: '350 m · 4 mins walk' },
                      { category: 'Highway', name: 'Coastal Express Road', distance: '3.2 km · 7 mins drive' },
                      { category: 'Education', name: 'International Baccalaureate School', distance: '1.1 km · 4 mins drive' },
                      { category: 'Healthcare', name: 'Multi-specialty Research Hospital', distance: '1.8 km · 5 mins drive' },
                      { category: 'Airport', name: 'International Airport', distance: '6.8 km · 15 mins drive' },
                      { category: 'Business', name: 'Financial Corporate District', distance: '600 m · 6 mins walk' }
                    ]
                ).map((item, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/60 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-7 h-7 rounded-lg bg-slate-200 dark:bg-slate-800 flex items-center justify-center shrink-0">
                        {item.category === 'Transit' && <Clock className="w-3.5 h-3.5 text-blue-500" />}
                        {item.category === 'Airport' && <Navigation className="w-3.5 h-3.5 text-purple-500" />}
                        {item.category === 'Highway' && <Car className="w-3.5 h-3.5 text-amber-500" />}
                        {item.category === 'Healthcare' && <Heart className="w-3.5 h-3.5 text-rose-500" />}
                        {item.category === 'Education' && <Award className="w-3.5 h-3.5 text-indigo-500" />}
                        {item.category === 'Business' && <Building2 className="w-3.5 h-3.5 text-emerald-500" />}
                        {item.category === 'Leisure' && <Sparkles className="w-3.5 h-3.5 text-pink-500" />}
                      </div>
                      <div className="min-w-0">
                        <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                          {item.category}
                        </span>
                        <span className="font-semibold text-xs text-slate-900 dark:text-white truncate block">
                          {item.name}
                        </span>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300 shrink-0">
                      {item.distance}
                    </span>
                  </div>
                ))}
              </div>

              {project.neighborhoodProfile && (
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed border-t border-slate-100 dark:border-slate-800 pt-3">
                  {project.neighborhoodProfile}
                </p>
              )}
            </div>

            {/* ── COMPARATIVE INSIGHTS CARD ── */}
            <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-900 text-white shadow-md">
              <div className="flex items-center gap-2 mb-2">
                <Flame className="w-5 h-5 text-rose-400" />
                <h3 className="text-base font-bold text-white">
                  Comparative Value Intelligence
                </h3>
              </div>
              <p className="text-xs text-slate-300 mb-5">
                Automated algorithmic comparison against other units in {project.name}:
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-slate-800/80 border border-slate-700">
                  <span className="text-xs text-slate-400 block">Pricing Advantage</span>
                  <span className="text-xl font-black text-emerald-400 mt-1 block">
                    {unit.comparativeInsights?.priceDiffPercent
                      ? `${Math.abs(unit.comparativeInsights.priceDiffPercent)}% Below Avg`
                      : '4.2% Lower'}
                  </span>
                  <p className="text-[11px] text-slate-300 mt-1">
                    Competitive entry price compared to higher-floor equivalents.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-slate-800/80 border border-slate-700">
                  <span className="text-xs text-slate-400 block">Carpet Efficiency</span>
                  <span className="text-xl font-black text-blue-400 mt-1 block">
                    {unit.comparativeInsights?.carpetEfficiencyPercent || 82}% Usable
                  </span>
                  <p className="text-[11px] text-slate-300 mt-1">
                    Delivers 6% more living area than typical regional floor layouts.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-slate-800/80 border border-slate-700">
                  <span className="text-xs text-slate-400 block">Vastu Standing</span>
                  <span className="text-xl font-black text-amber-400 mt-1 block">
                    {unit.comparativeInsights?.vastuRank || 'Top 5% Tier'}
                  </span>
                  <p className="text-[11px] text-slate-300 mt-1">
                    Highest rated entrance and ventilation in the entire tower wing.
                  </p>
                </div>
              </div>
            </div>

            {/* ── PROJECT & TOWER AMENITIES ── */}
            <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
                <Award className="w-4 h-4 text-purple-500" />
                Resort & Tower Shared Amenities
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {(project.masterAssets?.sharedAmenities && project.masterAssets.sharedAmenities.length > 0
                  ? project.masterAssets.sharedAmenities
                  : [
                      { title: 'Temperature-Controlled Infinity Pool', description: 'Olympic-length sky pool with private cabanas' },
                      { title: 'TechnoGym Wellness Arena & Spa', description: 'Certified personal training, steam & sauna suites' },
                      { title: 'Residents Screening Cinema & Salon', description: 'Dolby Atmos acoustic screening room' },
                      { title: 'Rooftop Observatory Deck', description: 'Panoramic telescopes with 360° city horizon views' },
                      { title: 'Dedicated EV Supercharging Bays', description: 'Multi-car DC fast chargers on all podiums' }
                    ]
                ).map((amenity, i) => (
                  <div key={i} className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                    <Check className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    <div>
                      <h4 className="font-bold text-xs text-slate-900 dark:text-white">
                        {amenity.title}
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {amenity.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Developer Trust & Credentials */}
            <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
              <span className="text-xs uppercase font-bold text-slate-400 tracking-wider block mb-1">
                About The Developer
              </span>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {project.developerName}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
                {project.developerContext?.developerStory ||
                  'Over 28 years of engineering excellence, delivering landmark residential high-rises and commercial towers across Mumbai, Pune, and Dubai with zero project delivery delays.'}
              </p>
              <div className="flex flex-wrap items-center gap-6 mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs">
                <div>
                  <span className="text-slate-400 block text-[10px]">Track Record</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {project.developerContext?.totalDeliveredSqFt || '14.5 Million Sq.Ft Delivered'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Statutory Registration</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    RERA #{project.reraNumber}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">On-Time Handover</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    100% Track Record
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* ── RIGHT COLUMN: AIRBNB-STYLE STICKY RESERVATION CARD ── */}
          <div className="lg:col-span-1">
            <div className="sticky top-20 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl space-y-6">
              {/* Price Header */}
              <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
                <span className="text-xs text-slate-400 font-semibold block">All-Inclusive Price</span>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-3xl font-black text-slate-900 dark:text-white">
                    {formattedPrice}
                  </span>
                  <span className="text-xs text-slate-500">verified</span>
                </div>
                <div className="flex items-center gap-1.5 mt-2 text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Direct Developer Guaranteed Allocation
                </div>
              </div>

              {/* Price Breakdown Preview */}
              <div className="space-y-2 text-xs">
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>Base Agreement Value</span>
                  <span className="font-mono font-semibold">
                    {unit.currency === 'AED' ? 'AED' : '₹'} {unit.totalAgreementValue.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>Covered Parking Allocation</span>
                  <span className="font-semibold text-emerald-600">Included</span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>Floor Rise & PLC</span>
                  <span className="font-semibold text-emerald-600">Included</span>
                </div>
                <div className="flex justify-between text-slate-500 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <span>Estimated Bank EMI</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {unit.currency === 'AED'
                      ? 'AED 14,200 / month'
                      : '₹ 3.95 Lakhs / month'}
                  </span>
                </div>
              </div>

              {/* VIP Site Visit Booking Form */}
              <div className="pt-2">
                <h4 className="font-bold text-xs uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-rose-500" />
                  Schedule Private Viewing Tour
                </h4>

                {visitSuccess ? (
                  <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-center">
                    <CheckCircle className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                    <h5 className="font-bold text-xs text-emerald-900 dark:text-emerald-200">
                      Site Visit Reserved!
                    </h5>
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-300 mt-1">
                      Our sales director will reach out via WhatsApp with chauffeur pickup confirmation for {visitDate}.
                    </p>
                  </div>
                ) : (
                  <form onSubmit={handleScheduleVisit} className="space-y-3">
                    <div>
                      <input
                        type="text"
                        placeholder="Your Full Name"
                        value={visitName}
                        onChange={(e) => setVisitName(e.target.value)}
                        required
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs focus:ring-2 focus:ring-rose-500 outline-none"
                      />
                    </div>
                    <div>
                      <input
                        type="tel"
                        placeholder="WhatsApp Phone Number"
                        value={visitPhone}
                        onChange={(e) => setVisitPhone(e.target.value)}
                        required
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs focus:ring-2 focus:ring-rose-500 outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="date"
                        value={visitDate}
                        onChange={(e) => setVisitDate(e.target.value)}
                        className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs focus:ring-2 focus:ring-rose-500 outline-none"
                      />
                      <select
                        value={visitTime}
                        onChange={(e) => setVisitTime(e.target.value)}
                        className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs focus:ring-2 focus:ring-rose-500 outline-none"
                      >
                        <option value="10:00 AM - 11:30 AM">10:00 AM</option>
                        <option value="11:30 AM - 01:00 PM">11:30 AM</option>
                        <option value="02:30 PM - 04:00 PM">02:30 PM</option>
                        <option value="04:30 PM - 06:00 PM">04:30 PM (Sunset)</option>
                      </select>
                    </div>

                    <label className="flex items-center gap-2 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={needCab}
                        onChange={(e) => setNeedCab(e.target.checked)}
                        className="rounded text-rose-500 focus:ring-rose-400"
                      />
                      <span className="text-[11px] text-slate-600 dark:text-slate-400">
                        Request complimentary chauffeur pickup & return
                      </span>
                    </label>

                    <button
                      type="submit"
                      disabled={isSubmittingVisit}
                      className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 active:scale-98 text-white font-bold text-xs shadow-md transition cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      {isSubmittingVisit ? 'Scheduling...' : 'Confirm Private Site Tour'}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </form>
                )}
              </div>

              {/* 1-Click WhatsApp Direct CTA */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <button
                  type="button"
                  onClick={handleDirectWhatsApp}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4" />
                  Chat on WhatsApp with Sales Desk
                </button>

                <a
                  href={`tel:${unit.salesContact?.agentPhone || '+919876588001'}`}
                  className="w-full py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-300 font-semibold text-xs flex items-center justify-center gap-2 transition"
                >
                  <Phone className="w-3.5 h-3.5" />
                  Call {unit.salesContact?.agentName || 'Sales Team'}
                </a>
              </div>

              <div className="text-[11px] text-slate-400 text-center flex items-center justify-center gap-1">
                <ShieldCheck className="w-3 h-3 text-emerald-500" />
                Zero Brokerage · Direct Developer Inventory
              </div>
            </div>
          </div>
        </div>

        {/* ── SIMILAR UNITS COMPARISON ── */}
        {similarUnits.length > 0 && (
          <section className="mt-16 pt-8 border-t border-slate-200 dark:border-slate-800">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">
              Similar Available Units in {project.name}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {similarUnits.map((simUnit) => (
                <a
                  key={simUnit._id}
                  href={`/p/${project.slug || 'project'}/${simUnit.unitNumber}`}
                  className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-rose-400 transition group block"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-bold text-sm text-slate-900 dark:text-white group-hover:text-rose-500 transition">
                      Unit {simUnit.unitNumber}
                    </span>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      {simUnit.unitType}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
                    {simUnit.tower} · Floor {simUnit.floor} · {simUnit.facing}
                  </p>
                  <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-slate-400">{simUnit.carpetAreaSqFt} sq.ft</span>
                    <span className="font-extrabold text-slate-900 dark:text-white">
                      {simUnit.currency === 'AED'
                        ? `AED ${(simUnit.totalAgreementValue / 1000000).toFixed(2)}M`
                        : `₹ ${(simUnit.totalAgreementValue / 10000000).toFixed(2)} Cr`}
                    </span>
                  </div>
                </a>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* ── MOBILE STICKY BOTTOM ACTION BAR ── */}
      <div className="fixed bottom-0 inset-x-0 z-40 md:hidden bg-white/95 dark:bg-[#0f172a]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 p-3 px-4 flex items-center justify-between gap-3 shadow-lg">
        <div>
          <span className="text-[10px] text-slate-400 block font-semibold">All-Inclusive</span>
          <span className="font-black text-base text-rose-600 dark:text-rose-400">
            {formattedPrice}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleDirectWhatsApp}
            className="px-3 py-2 rounded-xl bg-emerald-600 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            WhatsApp
          </button>
          <button
            onClick={() => {
              window.scrollTo({ top: 900, behavior: 'smooth' });
            }}
            className="px-3.5 py-2 rounded-xl bg-rose-600 text-white font-bold text-xs shadow-xs"
          >
            Book Visit
          </button>
        </div>
      </div>

      {/* ── FULLSCREEN PHOTO LIGHTBOX MODAL ── */}
      {isGalleryOpen && (
        <div className="fixed inset-0 z-50 bg-black/95 flex flex-col">
          <div className="p-4 flex items-center justify-between text-white border-b border-white/10">
            <span className="text-sm font-semibold">
              Unit {unit.unitNumber} Photo Gallery ({activePhotoIndex + 1} / {allPhotos.length})
            </span>
            <button
              onClick={() => setIsGalleryOpen(false)}
              className="p-1.5 rounded-full hover:bg-white/10 text-white cursor-pointer"
            >
              <X className="w-6 h-6" />
            </button>
          </div>

          <div className="flex-1 relative flex items-center justify-center p-4">
            <img
              src={allPhotos[activePhotoIndex]}
              alt={`Photo ${activePhotoIndex + 1}`}
              className="max-h-[80vh] max-w-full object-contain rounded-lg"
            />

            <button
              onClick={() =>
                setActivePhotoIndex((prev) => (prev > 0 ? prev - 1 : allPhotos.length - 1))
              }
              className="absolute left-4 p-2 rounded-full bg-black/60 text-white hover:bg-black/80 cursor-pointer"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>

            <button
              onClick={() =>
                setActivePhotoIndex((prev) => (prev < allPhotos.length - 1 ? prev + 1 : 0))
              }
              className="absolute right-4 p-2 rounded-full bg-black/60 text-white hover:bg-black/80 cursor-pointer"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </div>

          {/* Thumbnails */}
          <div className="p-3 bg-black/40 flex items-center justify-center gap-2 overflow-x-auto">
            {allPhotos.map((photo, i) => (
              <img
                key={i}
                src={photo}
                alt=""
                onClick={() => setActivePhotoIndex(i)}
                className={`w-14 h-14 object-cover rounded-lg cursor-pointer border-2 transition ${
                  activePhotoIndex === i ? 'border-rose-500 scale-105' : 'border-transparent opacity-60'
                }`}
              />
            ))}
          </div>
        </div>
      )}

      {/* ── FLOOR PLAN FULLSCREEN MODAL ── */}
      {isFloorPlanZoomed && (
        <div className="fixed inset-0 z-50 bg-black/90 flex flex-col p-4 backdrop-blur-sm">
          <div className="flex items-center justify-between text-white mb-2">
            <div>
              <h3 className="font-bold text-sm">
                Architectural Blueprint · Unit {unit.unitNumber} ({unit.unitType})
              </h3>
              <p className="text-xs text-slate-400">
                Usable RERA Carpet: {unit.carpetAreaSqFt} sq.ft · Super Built-up: {unit.superBuiltUpSqFt} sq.ft
              </p>
            </div>
            <button
              onClick={() => setIsFloorPlanZoomed(false)}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 flex items-center justify-center p-4">
            <img
              src={
                unit.assets?.floorPlanUrl ||
                'https://images.unsplash.com/photo-1600585152220-90363fe7e115?auto=format&fit=crop&w=1200&q=80'
              }
              alt="Floor Plan Large"
              className="max-h-[85vh] max-w-full object-contain rounded-xl bg-white p-4 shadow-2xl"
            />
          </div>
        </div>
      )}

      {/* ── SHARE MODAL ── */}
      {isShareModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="w-full max-w-md p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl relative">
            <button
              onClick={() => setIsShareModalOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="font-bold text-base text-slate-900 dark:text-white mb-1">
              Share Unit Micro-Listing
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Direct interactive Airbnb-style link for prospective buyers.
            </p>

            <div className="space-y-3">
              <button
                onClick={handleDirectWhatsApp}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs cursor-pointer transition"
              >
                <MessageCircle className="w-4 h-4" />
                Share Directly via WhatsApp
              </button>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={typeof window !== 'undefined' ? window.location.href : ''}
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono select-all outline-none"
                />
                <button
                  onClick={handleCopyLink}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-bold shrink-0 cursor-pointer transition"
                >
                  {copiedLink ? 'Copied!' : 'Copy'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

