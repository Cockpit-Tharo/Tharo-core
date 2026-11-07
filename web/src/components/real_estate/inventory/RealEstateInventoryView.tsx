'use client';

import React, { useState, useEffect } from 'react';
import {
  Grid3X3,
  Search,
  Plus,
  Clock,
  User,
  ShieldCheck,
  FileText,
  DollarSign,
  AlertCircle,
  CheckCircle2,
  Lock,
  Unlock,
  Printer,
  Share2,
  MessageCircle,
  ExternalLink,
  Copy,
  Check,
  X,
  Compass,
  Layers,
  Sparkles,
  Maximize2,
  ArrowRight,
  ArrowLeft,
  Eye,
  Camera,
  Navigation
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { RealEstateUnit, CostSheetBreakdown, UnitStatus } from '@/types/realEstate';

export const RealEstateInventoryView: React.FC = () => {
  const [units, setUnits] = useState<RealEstateUnit[]>([]);
  const [loading, setLoading] = useState(true);
  const [towerFilter, setTowerFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Status Modal Inputs
  const [selectedUnitForStatus, setSelectedUnitForStatus] = useState<RealEstateUnit | null>(null);
  const [newStatus, setNewStatus] = useState<UnitStatus>('Held');
  const [buyerName, setBuyerName] = useState('');
  const [agentName, setAgentName] = useState('Vikram Singhania');
  const [holdMinutes, setHoldMinutes] = useState(60);

  // Cost Sheet Modal
  const [costSheetData, setCostSheetData] = useState<CostSheetBreakdown | null>(null);
  const [isCostSheetOpen, setIsCostSheetOpen] = useState(false);

  // WhatsApp Share Modal
  const [selectedUnitForShare, setSelectedUnitForShare] = useState<RealEstateUnit | null>(null);
  const [sharePreviewData, setSharePreviewData] = useState<{
    publicUrl: string;
    shareMessage: string;
    whatsappShareUrl: string;
  } | null>(null);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [targetBuyerPhone, setTargetBuyerPhone] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [loadingSharePreview, setLoadingSharePreview] = useState(false);

  // Multi-Step Add Unit Modal
  const [isAddUnitModalOpen, setIsAddUnitModalOpen] = useState(false);
  const [addStep, setAddStep] = useState(1);
  const [isSubmittingUnit, setIsSubmittingUnit] = useState(false);

  // New Unit Form State
  const [newUnit, setNewUnit] = useState({
    projectId: 'PRJ-MUM-01',
    projectName: 'Skyline Elysium Towers',
    projectSlug: 'skyline-elysium-towers',
    tower: 'Tower A',
    floor: 12,
    unitNumber: 'A-1201',
    unitType: '3BHK',
    carpetAreaSqFt: 1450,
    superBuiltUpSqFt: 1950,
    balconyAreaSqFt: 180,
    orientation: 'North-East',
    facing: 'Sea View',
    scenicViews: ['Arabian Sea Sunset', 'Central Park Greens'],
    baseRatePerSqFt: 35000,
    floorRisePerSqFt: 150,
    plcCharge: 500000,
    carParkingCost: 1500000,
    clubhouseCharges: 450000,
    currency: 'INR' as 'INR' | 'AED',
    status: 'Available' as UnitStatus,
    vastuScore: 95,
    vastuEntrance: 'North-East (Ishanya)',
    vastuKitchen: 'South-East (Agneya)',
    vastuBedroom: 'South-West (Nairutya)',
    vastuSummary: 'Rectangular footprint with optimal sunlight and cross-ventilation.',
    heroImage: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1200&q=80',
    floorPlanUrl: 'https://images.unsplash.com/photo-1600585152220-90363fe7e115?auto=format&fit=crop&w=1200&q=80',
    agentName: 'Vikram Singhania',
    agentPhone: '+91 98765 88001'
  });

  const fetchUnits = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (towerFilter !== 'all') params.set('tower', towerFilter);
      if (statusFilter !== 'all') params.set('status', statusFilter);

      const res = await apiClient(`/api/real-estate/inventory?${params.toString()}`);
      if (res?.units) setUnits(res.units);
    } catch {
      // Fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUnits();
  }, [towerFilter, statusFilter]);

  const handleOpenShare = async (unit: RealEstateUnit) => {
    setSelectedUnitForShare(unit);
    setIsShareModalOpen(true);
    setLoadingSharePreview(true);
    setCopiedLink(false);

    try {
      const res = await apiClient(`/api/real-estate/units/${unit._id}/share-preview`);
      if (res?.success) {
        setSharePreviewData(res);
      }
    } catch (err: any) {
      alert(`Could not load share preview: ${err.message}`);
    } finally {
      setLoadingSharePreview(false);
    }
  };

  const handleCopyShareLink = () => {
    if (!sharePreviewData?.publicUrl) return;
    navigator.clipboard.writeText(sharePreviewData.publicUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleSendToWhatsApp = () => {
    if (!sharePreviewData) return;
    let url = sharePreviewData.whatsappShareUrl;
    if (targetBuyerPhone.trim()) {
      const cleanPhone = targetBuyerPhone.replace(/\D/g, '');
      url = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(sharePreviewData.shareMessage)}`;
    }
    window.open(url, '_blank');
  };

  const handleUpdateStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUnitForStatus) return;
    try {
      await apiClient(`/api/real-estate/inventory/${selectedUnitForStatus._id}/status`, {
        method: 'PUT',
        body: JSON.stringify({
          status: newStatus,
          buyerName: newStatus !== 'Available' ? buyerName : undefined,
          agentName: newStatus !== 'Available' ? agentName : undefined,
          holdDurationMinutes: holdMinutes
        })
      });
      setSelectedUnitForStatus(null);
      fetchUnits();
    } catch (err: any) {
      alert(`Error updating unit status: ${err.message}`);
    }
  };

  const handleGenerateCostSheet = async (unit: RealEstateUnit) => {
    try {
      const res = await apiClient('/api/real-estate/calculate-cost-sheet', {
        method: 'POST',
        body: JSON.stringify({
          unitNumber: unit.unitNumber,
          projectName: unit.projectName,
          tower: unit.tower,
          carpetAreaSqFt: unit.carpetAreaSqFt,
          baseRatePerSqFt: unit.baseRatePerSqFt,
          floor: unit.floor,
          floorRisePerSqFt: unit.floorRisePerSqFt,
          plcCharge: unit.plcCharge,
          carParkingCost: unit.carParkingCost,
          country: unit.currency === 'AED' ? 'AE' : 'IN'
        })
      });
      if (res?.costSheet) {
        setCostSheetData(res.costSheet);
        setIsCostSheetOpen(true);
      }
    } catch (err: any) {
      alert(`Error generating cost sheet: ${err.message}`);
    }
  };

  // Calculate live price for new unit
  const calculatedAgreementValue =
    newUnit.carpetAreaSqFt *
      (newUnit.baseRatePerSqFt + Math.max(0, newUnit.floor - 1) * newUnit.floorRisePerSqFt) +
    newUnit.plcCharge +
    newUnit.carParkingCost;

  const handleCreateUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsSubmittingUnit(true);
      const slug = `unit-${newUnit.unitNumber.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;

      const payload = {
        projectId: newUnit.projectId,
        projectName: newUnit.projectName,
        projectSlug: newUnit.projectSlug,
        unitNumber: newUnit.unitNumber,
        slug,
        tower: newUnit.tower,
        floor: Number(newUnit.floor),
        unitType: newUnit.unitType,
        carpetAreaSqFt: Number(newUnit.carpetAreaSqFt),
        superBuiltUpSqFt: Number(newUnit.superBuiltUpSqFt),
        balconyAreaSqFt: Number(newUnit.balconyAreaSqFt),
        orientation: newUnit.orientation,
        facing: newUnit.facing,
        scenicViews: newUnit.scenicViews,
        baseRatePerSqFt: Number(newUnit.baseRatePerSqFt),
        floorRisePerSqFt: Number(newUnit.floorRisePerSqFt),
        plcCharge: Number(newUnit.plcCharge),
        carParkingCost: Number(newUnit.carParkingCost),
        totalAgreementValue: calculatedAgreementValue,
        currency: newUnit.currency,
        status: newUnit.status,
        vastu: {
          isCompliant: true,
          complianceScore: Number(newUnit.vastuScore),
          entranceFacing: newUnit.vastuEntrance,
          kitchenPlacement: newUnit.vastuKitchen,
          masterBedroomPlacement: newUnit.vastuBedroom,
          summary: newUnit.vastuSummary
        },
        comparativeInsights: {
          priceDiffPercent: -3.8,
          carpetEfficiencyPercent: 82,
          floorPremiumTag: `High floor elevation in ${newUnit.tower} with unobstructed breeze.`,
          vastuRank: 'Vastu Grade A Certified'
        },
        pricingDetails: {
          baseRatePerSqFt: Number(newUnit.baseRatePerSqFt),
          floorRisePerSqFt: Number(newUnit.floorRisePerSqFt),
          plcCharge: Number(newUnit.plcCharge),
          carParkingCost: Number(newUnit.carParkingCost),
          clubhouseCharges: Number(newUnit.clubhouseCharges),
          statutoryLevies: {
            stampDuty: Math.round(calculatedAgreementValue * 0.06),
            registration: 30000,
            gst: Math.round(calculatedAgreementValue * 0.05)
          },
          allInclusiveAgreementValue: Math.round(calculatedAgreementValue * 1.11 + 30000),
          currency: newUnit.currency
        },
        assets: {
          heroImage: newUnit.heroImage,
          galleryImages: [
            'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=80',
            'https://images.unsplash.com/photo-1600566753376-12c8ab7fb75b?auto=format&fit=crop&w=1200&q=80'
          ],
          floorPlanUrl: newUnit.floorPlanUrl,
          interiorRenders: [],
          architecturalSpecs: [
            { spaceName: 'Living & Dining Room', dimensions: '24\'0" x 15\'0"', flooring: 'Italian Botticino Marble' },
            { spaceName: 'Master Bedroom', dimensions: '16\'0" x 14\'0"', flooring: 'Hardwood Oak' }
          ]
        },
        salesContact: {
          agentName: newUnit.agentName,
          agentPhone: newUnit.agentPhone,
          agentTitle: 'Direct Developer Sales Director'
        }
      };

      const res = await apiClient('/api/real-estate/inventory', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      if (res?.unit) {
        setIsAddUnitModalOpen(false);
        setAddStep(1);
        fetchUnits();
        alert(`Unit ${newUnit.unitNumber} created successfully! Micro-listing generated at /p/${newUnit.projectSlug}/${newUnit.unitNumber}`);
      }
    } catch (err: any) {
      alert(`Error creating unit: ${err.message}`);
    } finally {
      setIsSubmittingUnit(false);
    }
  };

  const formatPrice = (val: number, cur: string = 'INR') => {
    if (cur === 'AED') return `AED ${val.toLocaleString()}`;
    if (val >= 10000000) return `₹${(val / 10000000).toFixed(2)} Cr`;
    if (val >= 100000) return `₹${(val / 100000).toFixed(2)} L`;
    return `₹${val.toLocaleString()}`;
  };

  const filteredUnits = units.filter((u) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      u.unitNumber.toLowerCase().includes(q) ||
      u.tower.toLowerCase().includes(q) ||
      u.projectName.toLowerCase().includes(q) ||
      u.unitType.toLowerCase().includes(q)
    );
  });

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
      {/* ── HEADER & SEARCH ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <Grid3X3 className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            Unit Stacking Plan & Dynamic Micro-Listing Engine
          </h2>
          <p className="text-xs text-slate-500">
            Real-time multi-tower inventory matrix with 1-click WhatsApp Airbnb-style link generation.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setAddStep(1);
              setIsAddUnitModalOpen(true);
            }}
            className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Inventory Unit</span>
          </button>
        </div>
      </div>

      {/* ── FILTER & SEARCH TOOLBAR ── */}
      <div className="flex flex-wrap items-center gap-2 bg-white dark:bg-[#0f172a] p-2.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs">
        <div className="flex-1 min-w-[200px] relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search unit # (e.g. A-1001), tower, typology..."
            className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>

        <select
          value={towerFilter}
          onChange={(e) => setTowerFilter(e.target.value)}
          className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-300 font-medium cursor-pointer"
        >
          <option value="all">All Towers</option>
          <option value="Tower A">Tower A (Solitaire)</option>
          <option value="Tower 1">Tower 1 (Waterfront)</option>
          <option value="Tower 2">Tower 2 (Sky Garden)</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-300 font-medium cursor-pointer"
        >
          <option value="all">All Statuses</option>
          <option value="Available">Available</option>
          <option value="Held">Held (Timed)</option>
          <option value="Reserved">Reserved</option>
          <option value="Booked">Booked</option>
        </select>
      </div>

      {/* ── INVENTORY GRID ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {filteredUnits.map((unit) => {
          const projectSlug =
            unit.projectSlug || (unit.projectName || 'project').toLowerCase().replace(/\s+/g, '-');

          return (
            <div
              key={unit._id}
              className={`p-4 rounded-2xl border shadow-xs flex flex-col justify-between space-y-3 transition ${
                unit.status === 'Available'
                  ? 'bg-white dark:bg-[#0f172a] border-slate-200/80 dark:border-slate-800 hover:border-emerald-500/50'
                  : unit.status === 'Held'
                  ? 'bg-amber-50/20 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/60'
                  : unit.status === 'Reserved'
                  ? 'bg-blue-50/20 dark:bg-blue-950/20 border-blue-200 dark:border-blue-900/60'
                  : 'bg-slate-50/40 dark:bg-slate-900/40 border-slate-200/60 dark:border-slate-800'
              }`}
            >
              <div>
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-extrabold text-base text-slate-900 dark:text-white">
                        Unit {unit.unitNumber}
                      </span>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        Flr {unit.floor}
                      </span>
                      {unit.vastu?.isCompliant && (
                        <span className="text-[10px] font-semibold px-1 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-200/60 flex items-center gap-0.5">
                          <Compass className="w-2.5 h-2.5" />
                          Vastu
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 font-medium mt-0.5">
                      {unit.projectName} · {unit.tower}
                    </p>
                  </div>

                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      unit.status === 'Available'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                        : unit.status === 'Held'
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                        : unit.status === 'Reserved'
                        ? 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
                        : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {unit.status}
                  </span>
                </div>

                {/* Unit Specifications */}
                <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/70 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800/80">
                  <div>
                    <span className="text-slate-400 block text-[10px]">Typology:</span>
                    <strong className="text-slate-900 dark:text-white">{unit.unitType}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Facing:</span>
                    <strong className="text-slate-900 dark:text-white truncate block">{unit.facing}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Carpet Area:</span>
                    <strong className="text-slate-900 dark:text-white">{unit.carpetAreaSqFt} sqft</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Base Rate:</span>
                    <strong className="text-slate-900 dark:text-white">
                      {unit.currency} {unit.baseRatePerSqFt.toLocaleString()}
                    </strong>
                  </div>
                </div>

                {/* Hold details if active */}
                {unit.status === 'Held' && unit.heldByBuyerName && (
                  <div className="mt-2 text-[11px] text-amber-700 dark:text-amber-400 flex items-center gap-1 font-semibold">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Held for {unit.heldByBuyerName}</span>
                  </div>
                )}

                <div className="mt-3 flex items-baseline justify-between">
                  <div>
                    <div className="text-[10px] text-slate-400">Total Agreement Value:</div>
                    <div className="font-bold text-sm text-slate-900 dark:text-white">
                      {formatPrice(unit.totalAgreementValue, unit.currency)}
                    </div>
                  </div>

                  <a
                    href={`/p/${projectSlug}/${unit.unitNumber}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] font-bold text-rose-500 hover:text-rose-600 flex items-center gap-1 transition"
                    title="Preview Live Micro-Listing"
                  >
                    <span>Airbnb View</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>

              {/* Action buttons */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center gap-1.5">
                {/* ONE-CLICK WHATSAPP SHARE BUTTON */}
                <button
                  type="button"
                  onClick={() => handleOpenShare(unit)}
                  className="flex-1 py-1.5 px-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
                  title="Share unit micro-listing via WhatsApp"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Share WhatsApp</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleGenerateCostSheet(unit)}
                  className="py-1.5 px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold text-xs transition flex items-center justify-center cursor-pointer"
                  title="Cost Sheet Breakdown"
                >
                  <FileText className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedUnitForStatus(unit);
                    setNewStatus(unit.status === 'Available' ? 'Held' : 'Available');
                    setBuyerName(unit.heldByBuyerName || '');
                  }}
                  className="py-1.5 px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold text-xs transition cursor-pointer"
                  title="Update Lock Status"
                >
                  Status
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* ── ONE-CLICK WHATSAPP SHARE MODAL ── */}
      {isShareModalOpen && selectedUnitForShare && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center">
                  <MessageCircle className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    Share Unit {selectedUnitForShare.unitNumber} via WhatsApp
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Sends a curated message with interactive Airbnb-style link to buyer.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsShareModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {loadingSharePreview ? (
              <div className="py-8 text-center text-xs text-slate-400">
                Generating dynamic micro-listing link...
              </div>
            ) : sharePreviewData ? (
              <div className="space-y-4 text-xs">
                {/* Live Message Preview Bubble */}
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                    WhatsApp Message Preview
                  </label>
                  <div className="p-3.5 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-800/40 text-slate-800 dark:text-slate-200 font-mono text-[11px] whitespace-pre-wrap leading-relaxed">
                    {sharePreviewData.shareMessage}
                  </div>
                </div>

                {/* Dynamic Link URL Box */}
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                    Dynamic Micro-Listing URL
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={sharePreviewData.publicUrl}
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white font-mono text-xs select-all outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleCopyShareLink}
                      className="px-3 py-2 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-bold text-xs flex items-center gap-1 cursor-pointer transition"
                    >
                      {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedLink ? 'Copied' : 'Copy'}</span>
                    </button>
                    <a
                      href={sharePreviewData.publicUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
                      title="Open Micro-Listing"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  </div>
                </div>

                {/* Target Buyer Phone Number */}
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                    Buyer WhatsApp Number (Optional)
                  </label>
                  <input
                    type="tel"
                    placeholder="e.g. +91 98201 12345 or +971 50 123 4567"
                    value={targetBuyerPhone}
                    onChange={(e) => setTargetBuyerPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white text-xs outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    Leave blank to open WhatsApp and pick any existing contact or chat thread.
                  </p>
                </div>

                {/* Action Buttons */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsShareModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-semibold cursor-pointer"
                  >
                    Done
                  </button>

                  <button
                    type="button"
                    onClick={handleSendToWhatsApp}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Launch in WhatsApp</span>
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* ── MULTI-STEP ADD UNIT INVENTORY MODAL ── */}
      {isAddUnitModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 shadow-2xl p-6 max-h-[90vh] overflow-y-auto space-y-4">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  Step {addStep} of 4
                </span>
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  Add Unit Inventory & Auto-Generate Micro-Listing
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddUnitModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Step Progress Pills */}
            <div className="grid grid-cols-4 gap-2 text-center text-[11px] font-semibold">
              <div
                className={`py-1.5 rounded-lg border ${
                  addStep === 1
                    ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-500 text-blue-600 dark:text-blue-400'
                    : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400'
                }`}
              >
                1. Hierarchy
              </div>
              <div
                className={`py-1.5 rounded-lg border ${
                  addStep === 2
                    ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-500 text-blue-600 dark:text-blue-400'
                    : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400'
                }`}
              >
                2. Vastu & Specs
              </div>
              <div
                className={`py-1.5 rounded-lg border ${
                  addStep === 3
                    ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-500 text-blue-600 dark:text-blue-400'
                    : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400'
                }`}
              >
                3. Commercials
              </div>
              <div
                className={`py-1.5 rounded-lg border ${
                  addStep === 4
                    ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-500 text-blue-600 dark:text-blue-400'
                    : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400'
                }`}
              >
                4. Assets & Slug
              </div>
            </div>

            <form onSubmit={handleCreateUnit} className="space-y-4 text-xs">
              {/* ── STEP 1: HIERARCHY ── */}
              {addStep === 1 && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Master Project
                      </label>
                      <select
                        value={newUnit.projectId}
                        onChange={(e) => {
                          const isDxb = e.target.value === 'PRJ-DXB-01';
                          setNewUnit({
                            ...newUnit,
                            projectId: e.target.value,
                            projectName: isDxb ? 'The Grand Canal Residences' : 'Skyline Elysium Towers',
                            projectSlug: isDxb ? 'the-grand-canal-residences' : 'skyline-elysium-towers',
                            currency: isDxb ? 'AED' : 'INR',
                            baseRatePerSqFt: isDxb ? 2400 : 35000,
                            tower: isDxb ? 'Tower 1' : 'Tower A'
                          });
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                      >
                        <option value="PRJ-MUM-01">Skyline Elysium Towers (Mumbai BKC)</option>
                        <option value="PRJ-DXB-01">The Grand Canal Residences (Dubai)</option>
                      </select>
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Tower / Wing
                      </label>
                      <input
                        type="text"
                        value={newUnit.tower}
                        onChange={(e) => setNewUnit({ ...newUnit, tower: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Unit Number *
                      </label>
                      <input
                        type="text"
                        required
                        value={newUnit.unitNumber}
                        onChange={(e) => setNewUnit({ ...newUnit, unitNumber: e.target.value })}
                        placeholder="e.g. A-1201"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white font-bold"
                      />
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Floor Number
                      </label>
                      <input
                        type="number"
                        value={newUnit.floor}
                        onChange={(e) => setNewUnit({ ...newUnit, floor: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                      />
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Typology
                      </label>
                      <select
                        value={newUnit.unitType}
                        onChange={(e) => setNewUnit({ ...newUnit, unitType: e.target.value as any })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white font-semibold"
                      >
                        <option value="1BHK">1 BHK Studio</option>
                        <option value="2BHK">2 BHK Executive</option>
                        <option value="3BHK">3 BHK Sky Suite</option>
                        <option value="4BHK">4 BHK Signature</option>
                        <option value="Penthouse">Crown Duplex Penthouse</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {/* ── STEP 2: VASTU & SPECS ── */}
              {addStep === 2 && (
                <div className="space-y-3">
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Carpet Area (sq.ft) *
                      </label>
                      <input
                        type="number"
                        required
                        value={newUnit.carpetAreaSqFt}
                        onChange={(e) =>
                          setNewUnit({
                            ...newUnit,
                            carpetAreaSqFt: Number(e.target.value),
                            superBuiltUpSqFt: Math.round(Number(e.target.value) * 1.35)
                          })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white font-mono"
                      />
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Balcony Area (sq.ft)
                      </label>
                      <input
                        type="number"
                        value={newUnit.balconyAreaSqFt}
                        onChange={(e) => setNewUnit({ ...newUnit, balconyAreaSqFt: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white font-mono"
                      />
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Primary Facing / View
                      </label>
                      <select
                        value={newUnit.facing}
                        onChange={(e) => setNewUnit({ ...newUnit, facing: e.target.value as any })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                      >
                        <option value="Sea View">Sea View Horizon</option>
                        <option value="Burj Khalifa View">Burj Khalifa View</option>
                        <option value="Park Facing">Central Park Facing</option>
                        <option value="East">East (Sunrise)</option>
                        <option value="North">North (Cooling)</option>
                      </select>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-800/40 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                        <Compass className="w-3.5 h-3.5 text-amber-500" />
                        Vastu Shastra Compliance Configurator
                      </span>
                      <span className="font-extrabold text-xs text-amber-600">
                        {newUnit.vastuScore}/100 Rating
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <span className="text-[10px] text-slate-500 block">Main Entrance</span>
                        <input
                          type="text"
                          value={newUnit.vastuEntrance}
                          onChange={(e) => setNewUnit({ ...newUnit, vastuEntrance: e.target.value })}
                          className="w-full px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-500 block">Kitchen Quadrant</span>
                        <input
                          type="text"
                          value={newUnit.vastuKitchen}
                          onChange={(e) => setNewUnit({ ...newUnit, vastuKitchen: e.target.value })}
                          className="w-full px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-500 block">Master Suite</span>
                        <input
                          type="text"
                          value={newUnit.vastuBedroom}
                          onChange={(e) => setNewUnit({ ...newUnit, vastuBedroom: e.target.value })}
                          className="w-full px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ── STEP 3: COMMERCIALS ── */}
              {addStep === 3 && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Base Rate (per sq.ft) *
                      </label>
                      <input
                        type="number"
                        required
                        value={newUnit.baseRatePerSqFt}
                        onChange={(e) => setNewUnit({ ...newUnit, baseRatePerSqFt: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white font-mono"
                      />
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Floor Rise (per sq.ft / floor)
                      </label>
                      <input
                        type="number"
                        value={newUnit.floorRisePerSqFt}
                        onChange={(e) => setNewUnit({ ...newUnit, floorRisePerSqFt: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Preferential Location Charge (PLC)
                      </label>
                      <input
                        type="number"
                        value={newUnit.plcCharge}
                        onChange={(e) => setNewUnit({ ...newUnit, plcCharge: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white font-mono"
                      />
                    </div>

                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        Car Parking Allocation Right
                      </label>
                      <input
                        type="number"
                        value={newUnit.carParkingCost}
                        onChange={(e) => setNewUnit({ ...newUnit, carParkingCost: Number(e.target.value) })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white font-mono"
                      />
                    </div>
                  </div>

                  {/* Live Calculated Price Callout */}
                  <div className="p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-900/60 flex items-center justify-between">
                    <div>
                      <span className="text-[11px] font-semibold text-slate-500 block">
                        Auto-Calculated Agreement Value:
                      </span>
                      <span className="text-lg font-black text-blue-600 dark:text-blue-400">
                        {formatPrice(calculatedAgreementValue, newUnit.currency)}
                      </span>
                    </div>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                      Live Formula Synchronized
                    </span>
                  </div>
                </div>
              )}

              {/* ── STEP 4: ASSETS & PUBLIC SLUG ── */}
              {addStep === 4 && (
                <div className="space-y-3">
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      Hero Gallery Image URL *
                    </label>
                    <input
                      type="url"
                      required
                      value={newUnit.heroImage}
                      onChange={(e) => setNewUnit({ ...newUnit, heroImage: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white text-xs"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                      Architectural Floor Plan Blueprint URL *
                    </label>
                    <input
                      type="url"
                      required
                      value={newUnit.floorPlanUrl}
                      onChange={(e) => setNewUnit({ ...newUnit, floorPlanUrl: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white text-xs"
                    />
                  </div>

                  {/* Slug Preview */}
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                      Dynamic Micro-Listing Route Provisioning
                    </span>
                    <span className="font-mono font-bold text-xs text-rose-500 block mt-1">
                      /p/{newUnit.projectSlug}/{newUnit.unitNumber}
                    </span>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Upon saving, this public URL is provisioned instantly for WhatsApp 1-click sharing.
                    </p>
                  </div>
                </div>
              )}

              {/* Step Navigation Controls */}
              <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                {addStep > 1 ? (
                  <button
                    type="button"
                    onClick={() => setAddStep(addStep - 1)}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 font-semibold cursor-pointer flex items-center gap-1.5"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back
                  </button>
                ) : (
                  <div />
                )}

                {addStep < 4 ? (
                  <button
                    type="button"
                    onClick={() => setAddStep(addStep + 1)}
                    className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer flex items-center gap-1.5 shadow-xs"
                  >
                    Next Step
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={isSubmittingUnit}
                    className="px-6 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer flex items-center gap-1.5 shadow-md"
                  >
                    {isSubmittingUnit ? 'Provisioning...' : 'Publish Unit & Activate Micro-Listing'}
                    <Sparkles className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── UNIT STATUS TRANSITION MODAL ── */}
      {selectedUnitForStatus && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <h3 className="font-bold text-base text-slate-900 dark:text-white">
              Update Status for Unit {selectedUnitForStatus.unitNumber}
            </h3>
            <p className="text-xs text-slate-500">
              Manage live transactional lock states, buyer reservation details, and hold expiration timers.
            </p>

            <form onSubmit={handleUpdateStatus} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Target Status
                </label>
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white font-semibold"
                >
                  <option value="Available">Available (Release Hold)</option>
                  <option value="Held">Held (Timed 60-min Lock)</option>
                  <option value="Reserved">Reserved (Token Paid)</option>
                  <option value="Booked">Booked (Agreement Signed)</option>
                  <option value="Sold">Sold (Full Escrow Cleared)</option>
                </select>
              </div>

              {newStatus !== 'Available' && (
                <>
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Buyer Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                      placeholder="e.g. Aditi Sharma"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Closing Agent / Broker
                    </label>
                    <input
                      type="text"
                      value={agentName}
                      onChange={(e) => setAgentName(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                    />
                  </div>

                  {newStatus === 'Held' && (
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Hold Timer (Minutes)
                      </label>
                      <input
                        type="number"
                        value={holdMinutes}
                        onChange={(e) => setHoldMinutes(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                      />
                    </div>
                  )}
                </>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setSelectedUnitForStatus(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-xs cursor-pointer"
                >
                  Confirm Transition
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── DYNAMIC COST SHEET MODAL ── */}
      {isCostSheetOpen && costSheetData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  Statutory Cost Sheet
                </span>
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  Unit {costSheetData.unitNumber} · {costSheetData.projectName}
                </h3>
                <p className="text-xs text-slate-500">
                  {costSheetData.tower} · Carpet Area: {costSheetData.carpetAreaSqFt} sq.ft
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsCostSheetOpen(false)}
                className="text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                Close ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="space-y-1.5 bg-slate-50 dark:bg-slate-900/60 p-3 rounded-xl border border-slate-100 dark:border-slate-800/80">
                <div className="font-bold text-slate-700 dark:text-slate-300 mb-1">
                  1. Agreement Value Breakdown
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Base Unit Consideration:</span>
                  <span>{formatPrice(costSheetData.basePrice, costSheetData.currency)}</span>
                </div>
                {costSheetData.floorRise > 0 && (
                  <div className="flex justify-between text-slate-600 dark:text-slate-400">
                    <span>Floor Rise Premium:</span>
                    <span>{formatPrice(costSheetData.floorRise, costSheetData.currency)}</span>
                  </div>
                )}
                {costSheetData.plcCharge > 0 && (
                  <div className="flex justify-between text-slate-600 dark:text-slate-400">
                    <span>Preferential Location Charge (PLC):</span>
                    <span>{formatPrice(costSheetData.plcCharge, costSheetData.currency)}</span>
                  </div>
                )}
                {costSheetData.carParkingCost > 0 && (
                  <div className="flex justify-between text-slate-600 dark:text-slate-400">
                    <span>Covered Parking Right:</span>
                    <span>{formatPrice(costSheetData.carParkingCost, costSheetData.currency)}</span>
                  </div>
                )}
                <div className="pt-1.5 border-t border-slate-200 dark:border-slate-800 flex justify-between font-bold text-slate-900 dark:text-white">
                  <span>Net Agreement Value:</span>
                  <span>{formatPrice(costSheetData.netAgreementValue, costSheetData.currency)}</span>
                </div>
              </div>

              <div className="space-y-1.5 bg-slate-50 dark:bg-slate-900/60 p-3 rounded-xl border border-slate-100 dark:border-slate-800/80">
                <div className="font-bold text-slate-700 dark:text-slate-300 mb-1">
                  2. Government & Statutory Duties
                </div>
                {costSheetData.statutoryCharges.map((chg, idx) => (
                  <div key={idx} className="flex justify-between text-slate-600 dark:text-slate-400">
                    <span>{chg.label}:</span>
                    <span>{formatPrice(chg.amount, costSheetData.currency)}</span>
                  </div>
                ))}
              </div>

              <div className="space-y-1.5 bg-slate-50 dark:bg-slate-900/60 p-3 rounded-xl border border-slate-100 dark:border-slate-800/80">
                <div className="font-bold text-slate-700 dark:text-slate-300 mb-1">
                  3. Infrastructure & Maintenance Corpus
                </div>
                {costSheetData.otherCharges.map((chg, idx) => (
                  <div key={idx} className="flex justify-between text-slate-600 dark:text-slate-400">
                    <span>{chg.label}:</span>
                    <span>{formatPrice(chg.amount, costSheetData.currency)}</span>
                  </div>
                ))}
              </div>

              <div className="p-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200/80 dark:border-blue-800/80 flex items-center justify-between text-sm font-bold text-slate-900 dark:text-white">
                <span>Grand Total (All-Inclusive):</span>
                <span className="text-base text-blue-600 dark:text-blue-400 font-extrabold">
                  {formatPrice(costSheetData.grandTotal, costSheetData.currency)}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Print Cost Sheet</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
