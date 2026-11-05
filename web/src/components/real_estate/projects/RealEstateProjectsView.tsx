'use client';

import React, { useState, useEffect } from 'react';
import {
  Layers,
  Search,
  Plus,
  Calculator,
  Building2,
  Calendar,
  TrendingUp,
  MapPin,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
  Percent,
  DollarSign
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { RealEstateProject, CountryCode } from '@/types/realEstate';

export const RealEstateProjectsView: React.FC = () => {
  const [projects, setProjects] = useState<RealEstateProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [isFeasibilityOpen, setIsFeasibilityOpen] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  // Feasibility Calculator States
  const [calcPlotArea, setCalcPlotArea] = useState(3000); // sq mtrs
  const [calcFSI, setCalcFSI] = useState(3.0);
  const [calcSellingRate, setCalcSellingRate] = useState(25000); // per sqft
  const [calcConstCost, setCalcConstCost] = useState(4500); // per sqft
  const [feasibilityResult, setFeasibilityResult] = useState<any>(null);

  // Form State for new project
  const [formName, setFormName] = useState('');
  const [formCode, setFormCode] = useState('');
  const [formDeveloper, setFormDeveloper] = useState('Skyline Realty Group');
  const [formCountry, setFormCountry] = useState<CountryCode>('IN');
  const [formCity, setFormCity] = useState('Mumbai');
  const [formLocation, setFormLocation] = useState('BKC, Mumbai');
  const [formRera, setFormRera] = useState('');
  const [formTotalUnits, setFormTotalUnits] = useState(160);
  const [formGDV, setFormGDV] = useState(3500000000);
  const [formConstCost, setFormConstCost] = useState(1800000000);

  const fetchProjects = async () => {
    try {
      setLoading(true);
      const res = await apiClient('/api/real-estate/projects');
      if (res?.projects) setProjects(res.projects);
    } catch {
      // Fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProjects();
  }, []);

  const handleRunFeasibility = async () => {
    try {
      const res = await apiClient('/api/real-estate/calculate-feasibility', {
        method: 'POST',
        body: JSON.stringify({
          plotAreaSqMtrs: Number(calcPlotArea),
          permissibleFSI: Number(calcFSI),
          avgSellingRatePerSqFt: Number(calcSellingRate),
          constructionCostPerSqFt: Number(calcConstCost),
          approvalCostPercent: 8
        })
      });
      if (res?.calculation) setFeasibilityResult(res.calculation);
    } catch (err: any) {
      alert(`Calculation error: ${err.message}`);
    }
  };

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const profit = Number(formGDV) - Number(formConstCost);
      const margin = formGDV > 0 ? ((profit / Number(formGDV)) * 100).toFixed(1) : 25;

      const payload = {
        name: formName,
        projectCode: formCode || `PRJ-${Math.floor(100 + Math.random() * 900)}`,
        developerName: formDeveloper,
        country: formCountry,
        city: formCity,
        location: formLocation,
        reraNumber: formRera || (formCountry === 'AE' ? 'DLD-PRJ-8812' : 'MH-RERA-P5180009981'),
        projectType: 'Residential',
        launchDate: new Date(),
        completionDate: new Date(Date.now() + 36 * 30 * 86400000),
        status: 'Under Construction',
        totalUnits: Number(formTotalUnits),
        availableUnits: Math.round(Number(formTotalUnits) * 0.7),
        grossDevelopmentValue: Number(formGDV),
        estimatedConstructionCost: Number(formConstCost),
        projectedProfitMargin: Number(margin),
        phases: [
          { phaseName: 'Phase 1', towerName: 'Tower A', totalFloors: 24, unitsCount: 80, completionTarget: 'Dec 2026' },
          { phaseName: 'Phase 2', towerName: 'Tower B', totalFloors: 24, unitsCount: 80, completionTarget: 'Dec 2027' }
        ]
      };

      await apiClient('/api/real-estate/projects', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      setIsCreateOpen(false);
      fetchProjects();
    } catch (err: any) {
      alert(`Error creating project: ${err.message}`);
    }
  };

  const formatCurrency = (val: number, cur: string = 'INR') => {
    if (cur === 'AED') return `AED ${val.toLocaleString()}`;
    if (val >= 10000000) return `₹${(val / 10000000).toFixed(1)} Cr`;
    if (val >= 100000) return `₹${(val / 100000).toFixed(1)} L`;
    return `₹${val.toLocaleString()}`;
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
      {/* ── HEADER ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            Developer Portfolios & Master Projects
          </h2>
          <p className="text-xs text-slate-500">
            Multi-phase project hierarchy, construction milestones, and statutory GDV feasibility.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setIsFeasibilityOpen(true);
              handleRunFeasibility();
            }}
            className="px-3 py-2 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 text-blue-700 dark:text-blue-300 font-semibold text-xs transition flex items-center gap-1.5 shadow-2xs cursor-pointer"
          >
            <Calculator className="w-4 h-4" />
            <span>Feasibility Engine</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFormName('');
              setFormCode(`PRJ-${Math.floor(100 + Math.random() * 900)}`);
              setFormRera('');
              setIsCreateOpen(true);
            }}
            className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Master Project</span>
          </button>
        </div>
      </div>

      {/* ── PROJECTS LIST ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {projects.map((proj) => (
          <div
            key={proj._id}
            className="p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] shadow-xs flex flex-col justify-between space-y-4"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10.5px] font-bold px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                      {proj.projectCode}
                    </span>
                    <span className="text-[10.5px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {proj.country === 'AE' ? 'Dubai' : 'India'}
                    </span>
                    <span className="text-[10.5px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                      {proj.status}
                    </span>
                  </div>
                  <h3 className="font-bold text-base text-slate-900 dark:text-white mt-1.5">
                    {proj.name}
                  </h3>
                  <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    <span>{proj.location}</span>
                  </p>
                </div>

                <div className="text-right">
                  <div className="text-xs text-slate-500">Gross Dev Value (GDV)</div>
                  <div className="text-base font-bold text-slate-900 dark:text-white">
                    {formatCurrency(proj.grossDevelopmentValue, proj.country === 'AE' ? 'AED' : 'INR')}
                  </div>
                </div>
              </div>

              {/* RERA & Compliance row */}
              <div className="mt-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs">
                <span className="text-slate-500 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  <span>Statutory RERA ID:</span>
                  <strong className="text-slate-800 dark:text-slate-200">{proj.reraNumber}</strong>
                </span>
                <span className="text-slate-500">
                  Margin: <strong className="text-emerald-600 dark:text-emerald-400">{proj.projectedProfitMargin}%</strong>
                </span>
              </div>

              {/* Inventory stats */}
              <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-center">
                <div>
                  <div className="text-xs text-slate-500">Total Units</div>
                  <div className="font-bold text-sm text-slate-900 dark:text-white mt-0.5">
                    {proj.totalUnits}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Available</div>
                  <div className="font-bold text-sm text-blue-600 dark:text-blue-400 mt-0.5">
                    {proj.availableUnits}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Booked/Sold</div>
                  <div className="font-bold text-sm text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {proj.totalUnits - proj.availableUnits}
                  </div>
                </div>
              </div>

              {/* Phases & Towers badges */}
              <div className="mt-3 space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  Active Towers & Phases:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {proj.phases.map((ph, idx) => (
                    <span
                      key={idx}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-300"
                    >
                      {ph.towerName} ({ph.totalFloors} flrs · {ph.unitsCount} units · Target: {ph.completionTarget})
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* ── FEASIBILITY CALCULATOR MODAL ── */}
      {isFeasibilityOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-xl rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calculator className="w-5 h-5 text-blue-600" />
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  Project Feasibility & GDV Viability Calculator
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsFeasibilityOpen(false)}
                className="text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                Close ✕
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Plot Area (Sq. Metres)
                </label>
                <input
                  type="number"
                  value={calcPlotArea}
                  onChange={(e) => setCalcPlotArea(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Permissible FSI / FAR
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={calcFSI}
                  onChange={(e) => setCalcFSI(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Avg Selling Realization (/sqft)
                </label>
                <input
                  type="number"
                  value={calcSellingRate}
                  onChange={(e) => setCalcSellingRate(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Estimated Construction Cost (/sqft)
                </label>
                <input
                  type="number"
                  value={calcConstCost}
                  onChange={(e) => setCalcConstCost(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleRunFeasibility}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs cursor-pointer"
              >
                Compute Feasibility
              </button>
            </div>

            {/* Computation Output Card */}
            {feasibilityResult && (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
                <div className="font-bold text-slate-900 dark:text-white text-sm border-b border-slate-200 dark:border-slate-800 pb-2 flex items-center justify-between">
                  <span>Feasibility Projection</span>
                  <span className="text-emerald-600 font-bold">
                    Margin: {feasibilityResult.profitMarginPct}%
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="text-slate-500">Total Plot Area:</div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {feasibilityResult.plotAreaSqFt.toLocaleString()} sq.ft
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Saleable Area (w/ Loading):</div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {feasibilityResult.saleableAreaSqFt.toLocaleString()} sq.ft
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Gross Development Value (GDV):</div>
                    <div className="font-bold text-blue-600 dark:text-blue-400">
                      ₹{(feasibilityResult.grossDevelopmentValue / 10000000).toFixed(2)} Cr
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Total Construction & Approval:</div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      ₹{(feasibilityResult.totalDevelopmentCost / 10000000).toFixed(2)} Cr
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <span className="font-bold text-slate-900 dark:text-white">
                    Projected Developer Profit:
                  </span>
                  <span className="font-bold text-base text-emerald-600 dark:text-emerald-400">
                    ₹{(feasibilityResult.projectedProfit / 10000000).toFixed(2)} Cr
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── CREATE PROJECT MODAL ── */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <h3 className="font-bold text-base text-slate-900 dark:text-white">
              Create New Developer Project
            </h3>

            <form onSubmit={handleSaveProject} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Project Name *
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g. Skyline Solitaire Heights"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Country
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
                    Location / Sub-market
                  </label>
                  <input
                    type="text"
                    required
                    value={formLocation}
                    onChange={(e) => setFormLocation(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Total Units Count
                  </label>
                  <input
                    type="number"
                    value={formTotalUnits}
                    onChange={(e) => setFormTotalUnits(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    RERA Registration No
                  </label>
                  <input
                    type="text"
                    value={formRera}
                    onChange={(e) => setFormRera(e.target.value)}
                    placeholder="P51800049210"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Estimated GDV (Value)
                  </label>
                  <input
                    type="number"
                    value={formGDV}
                    onChange={(e) => setFormGDV(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Est Construction Expense
                  </label>
                  <input
                    type="number"
                    value={formConstCost}
                    onChange={(e) => setFormConstCost(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </div>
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
                  Launch Project
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
