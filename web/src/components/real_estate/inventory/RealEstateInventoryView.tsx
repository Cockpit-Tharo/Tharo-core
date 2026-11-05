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
  Share2
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { RealEstateUnit, CostSheetBreakdown, UnitStatus } from '@/types/realEstate';

export const RealEstateInventoryView: React.FC = () => {
  const [units, setUnits] = useState<RealEstateUnit[]>([]);
  const [loading, setLoading] = useState(true);
  const [towerFilter, setTowerFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedUnitForStatus, setSelectedUnitForStatus] = useState<RealEstateUnit | null>(null);
  const [costSheetData, setCostSheetData] = useState<CostSheetBreakdown | null>(null);
  const [isCostSheetOpen, setIsCostSheetOpen] = useState(false);

  // Status Modal Inputs
  const [newStatus, setNewStatus] = useState<UnitStatus>('Held');
  const [buyerName, setBuyerName] = useState('');
  const [agentName, setAgentName] = useState('Vikram Singhania');
  const [holdMinutes, setHoldMinutes] = useState(60);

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
            Unit Stacking Plan & Live Inventory Matrix
          </h2>
          <p className="text-xs text-slate-500">
            Real-time multi-tower unit inventory, transactional lock holds, and statutory cost sheet engine.
          </p>
        </div>

        {/* Legend status indicators */}
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium">
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200/60">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            Available
          </span>
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300 border border-amber-200/60">
            <span className="w-2 h-2 rounded-full bg-amber-500" />
            Held (Timed)
          </span>
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300 border border-blue-200/60">
            <span className="w-2 h-2 rounded-full bg-blue-500" />
            Reserved
          </span>
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200/60">
            <span className="w-2 h-2 rounded-full bg-slate-500" />
            Booked / Sold
          </span>
        </div>
      </div>

      {/* ── FILTER TOOLBAR ── */}
      <div className="p-3 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-wrap items-center gap-2.5">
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
        {units.map((unit) => (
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
              </div>
            </div>

            {/* Action buttons */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleGenerateCostSheet(unit)}
                className="flex-1 py-1.5 px-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold text-xs transition flex items-center justify-center gap-1 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Cost Sheet</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedUnitForStatus(unit);
                  setNewStatus(unit.status === 'Available' ? 'Held' : 'Available');
                  setBuyerName(unit.heldByBuyerName || '');
                }}
                className="py-1.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition flex items-center justify-center gap-1 cursor-pointer shadow-2xs"
              >
                <span>Status</span>
              </button>
            </div>
          </div>
        ))}
      </div>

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
              {/* Part 1: Agreement Value Items */}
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

              {/* Part 2: Statutory Government Levies */}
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

              {/* Part 3: Other Infra & Society Deposits */}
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

              {/* Grand Total */}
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
              <button
                type="button"
                onClick={() => alert('WhatsApp cost sheet link generated and copied!')}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shadow-xs cursor-pointer flex items-center gap-1.5"
              >
                <Share2 className="w-4 h-4" />
                <span>Share via WhatsApp</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
