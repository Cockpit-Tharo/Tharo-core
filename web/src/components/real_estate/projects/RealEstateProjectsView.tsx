'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiClient } from '@/lib/api';
import { RealEstateProject } from '@/types/realEstate';
import {
  Building2,
  Calculator,
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  Layers,
  MapPin,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  TrendingUp
} from 'lucide-react';
import {
  RE_BTN_PRIMARY,
  RE_BTN_SECONDARY,
  RE_CARD,
  RE_INPUT,
  RE_LABEL,
  RE_PILL_ACTIVE,
  RE_PILL_BAR,
  RE_PILL_IDLE,
  RE_SURFACE,
  ReConfirmDialog,
  ReEmptyState,
  ReModal,
  ReToastBanner,
  useReToast
} from '../shared/RealEstatePrimitives';
import {
  escapeHtml,
  exportSafeCsv,
  extractErrorMessage,
  formatCompactMoney,
  openPrintableHtml
} from '../shared/realEstateUtils';

export const RealEstateProjectsView: React.FC = () => {
  const { toast, showToast, clearToast } = useReToast();
  const [projects, setProjects] = useState<RealEstateProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'portfolio' | 'feasibility'>('portfolio');
  const [searchQuery, setSearchQuery] = useState('');
  const [countryFilter, setCountryFilter] = useState<'all' | 'IN' | 'AE'>('all');

  // Create/Edit Project Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RealEstateProject | null>(null);
  const [saving, setSaving] = useState(false);
  const [formName, setFormName] = useState('');
  const [formCode, setFormCode] = useState('');
  const [formCountry, setFormCountry] = useState<'IN' | 'AE'>('IN');
  const [formCity, setFormCity] = useState('Mumbai');
  const [formLocation, setFormLocation] = useState('Worli Sea Face');
  const [formDeveloper, setFormDeveloper] = useState('Tharo Signature Developments');
  const [formType, setFormType] = useState<RealEstateProject['projectType']>('Residential');
  const [formStatus, setFormStatus] = useState<RealEstateProject['status']>('Under Construction');
  const [formTotalUnits, setFormTotalUnits] = useState(120);
  const [formAvailUnits, setFormAvailUnits] = useState(64);
  const [formRera, setFormRera] = useState('P51900051284');
  const [formGDV, setFormGDV] = useState(8500000000);
  const [formConstCost, setFormConstCost] = useState(4800000000);
  const [formTowersCsv, setFormTowersCsv] = useState('Tower A, Tower B');
  const [formPhases, setFormPhases] = useState<RealEstateProject['phases']>([
    { phaseName: 'Phase 1', towerName: 'Tower A', totalFloors: 36, unitsCount: 60, completionTarget: 'Dec 2026' },
    { phaseName: 'Phase 2', towerName: 'Tower B', totalFloors: 36, unitsCount: 60, completionTarget: 'Dec 2027' }
  ]);

  // Feasibility State
  const [plotArea, setPlotArea] = useState(4000);
  const [fsi, setFsi] = useState(3.2);
  const [sellingRate, setSellingRate] = useState(42000);
  const [constCostRate, setConstCostRate] = useState(6500);
  const [approvalPct, setApprovalPct] = useState(8);
  const [loadingPct, setLoadingPct] = useState(25);
  const [calculating, setCalculating] = useState(false);
  const [feasibilityRes, setFeasibilityRes] = useState<{
    plotAreaSqFt: number;
    totalBuiltUpAreaSqFt: number;
    saleableAreaSqFt: number;
    grossDevelopmentValue: number;
    baseConstructionCost: number;
    approvalAndStatutoryCost: number;
    totalDevelopmentCost: number;
    projectedProfit: number;
    profitMarginPct: number;
  } | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<{
    item: RealEstateProject;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [formFsi, setFormFsi] = useState(2.5);
  const [formBuildablePct, setFormBuildablePct] = useState(30);
  const [formOpenSpacePct, setFormOpenSpacePct] = useState(70);
  const [formCircleRate, setFormCircleRate] = useState(0);

  const fetchProjects = useCallback(async (showSpinner = true) => {
    try {
      if (showSpinner) setLoading(true);
      const res = await apiClient<{ success: boolean; projects: RealEstateProject[] }>(
        '/api/real-estate/projects'
      );
      if (res?.projects) setProjects(res.projects);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load projects portfolio.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  const handleCalculateFeasibility = useCallback(
    async (silent = false) => {
      try {
        if (!silent) setCalculating(true);
        const res = await apiClient<{ success: boolean; calculation: typeof feasibilityRes }>(
          '/api/real-estate/calculate-feasibility',
          {
            method: 'POST',
            body: JSON.stringify({
              plotAreaSqMtrs: Math.max(50, plotArea),
              permissibleFSI: Math.max(0.2, Math.min(25, fsi)),
              avgSellingRatePerSqFt: Math.max(100, sellingRate),
              constructionCostPerSqFt: Math.max(100, constCostRate),
              approvalCostPercent: Math.max(0, Math.min(50, approvalPct)),
              loadingPercent: Math.max(0, Math.min(60, loadingPct))
            })
          }
        );
        if (res?.calculation) setFeasibilityRes(res.calculation);
        if (!silent) showToast('Updated feasibility yield model.');
      } catch (err) {
        if (!silent) showToast(extractErrorMessage(err, 'Feasibility calculation failed.'), 'error');
      } finally {
        setCalculating(false);
      }
    },
    [plotArea, fsi, sellingRate, constCostRate, approvalPct, loadingPct, showToast]
  );

  useEffect(() => {
    void Promise.resolve().then(() => {
      fetchProjects(false);
      handleCalculateFeasibility(true);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((p) => {
      if (countryFilter !== 'all' && p.country !== countryFilter) return false;
      if (q) {
        const hay = `${p.name} ${p.projectCode} ${p.location} ${p.city} ${p.reraNumber || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [projects, countryFilter, searchQuery]);

  const openCreateModal = () => {
    setEditing(null);
    setFormName('');
    setFormCode(`PRJ-${Math.floor(100 + Math.random() * 900)}`);
    setFormCountry('IN');
    setFormCity('Mumbai');
    setFormLocation('Worli Sea Face');
    setFormDeveloper('Tharo Signature Developments');
    setFormType('Residential');
    setFormStatus('Under Construction');
    setFormTotalUnits(120);
    setFormAvailUnits(84);
    setFormRera('P51900051284');
    setFormGDV(8500000000);
    setFormConstCost(4800000000);
    setFormFsi(2.5);
    setFormBuildablePct(30);
    setFormOpenSpacePct(70);
    setFormCircleRate(0);
    setFormTowersCsv('Tower A, Tower B');
    setFormPhases([
      { phaseName: 'Phase 1', towerName: 'Tower A', totalFloors: 36, unitsCount: 60, completionTarget: 'Dec 2026' }
    ]);
    setModalOpen(true);
  };

  const openEditModal = (p: RealEstateProject) => {
    setEditing(p);
    setFormName(p.name);
    setFormCode(p.projectCode);
    setFormCountry(p.country === 'AE' ? 'AE' : 'IN');
    setFormCity(p.city);
    setFormLocation(p.location);
    setFormDeveloper(p.developerName || 'Tharo Signature Developments');
    setFormType(p.projectType);
    setFormStatus(p.status);
    setFormTotalUnits(p.totalUnits);
    setFormAvailUnits(p.availableUnits);
    setFormRera(p.reraNumber || '');
    setFormGDV(p.grossDevelopmentValue || 0);
    setFormConstCost(p.estimatedConstructionCost || 0);
    setFormFsi(p.permissibleFsi ?? 2.5);
    setFormBuildablePct(p.buildableLandPct ?? 30);
    setFormOpenSpacePct(p.openSpacePct ?? 70);
    setFormCircleRate(p.taxOverrides?.circleRatePerSqFt ?? 0);
    setFormTowersCsv((p.phases || []).map((ph) => ph.towerName).filter(Boolean).join(', ') || 'Tower A');
    setFormPhases(
      p.phases?.length
        ? p.phases
        : [{ phaseName: 'Phase 1', towerName: 'Tower A', totalFloors: 24, unitsCount: p.totalUnits, completionTarget: 'Dec 2026' }]
    );
    setModalOpen(true);
  };

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formLocation.trim()) {
      showToast('Project name and location are required.', 'error');
      return;
    }
    try {
      setSaving(true);
      const profit = Math.max(0, Number(formGDV) - Number(formConstCost));
      const margin = formGDV > 0 ? Number(((profit / Number(formGDV)) * 100).toFixed(1)) : 25;
      const towerNames = formTowersCsv
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const effectiveTowers = towerNames.length > 0 ? towerNames : ['Tower A'];
      const phases =
        editing && formPhases.length > 0 && effectiveTowers.length === formPhases.length
          ? formPhases.map((ph, idx) => ({ ...ph, towerName: effectiveTowers[idx] }))
          : effectiveTowers.map((towerName, idx) => ({
              phaseName: `Phase ${idx + 1}`,
              towerName,
              totalFloors: formPhases[idx]?.totalFloors || 32,
              unitsCount: Math.max(1, Math.round(Math.max(1, Number(formTotalUnits)) / effectiveTowers.length)),
              completionTarget: formPhases[idx]?.completionTarget || 'Dec 2027'
            }));

      const buildablePct = Math.max(5, Math.min(95, Number(formBuildablePct) || 30));
      const openPct = Math.max(5, Math.min(95, Number(formOpenSpacePct) || 100 - buildablePct));

      const payload = {
        name: formName.trim(),
        projectCode: formCode.trim() || `PRJ-${Math.floor(100 + Math.random() * 900)}`,
        developerName: formDeveloper.trim(),
        country: formCountry === 'AE' ? 'AE' : 'IN',
        city: formCity.trim() || 'Mumbai',
        location: formLocation.trim(),
        reraNumber: formRera.trim() || 'P51900051284',
        projectType: formType,
        launchDate: editing?.launchDate || new Date().toISOString(),
        completionDate: editing?.completionDate || new Date(Date.now() + 36 * 30 * 86400000).toISOString(),
        status: formStatus,
        totalUnits: Math.max(1, Number(formTotalUnits)),
        availableUnits: Math.min(Math.max(0, Number(formAvailUnits)), Math.max(1, Number(formTotalUnits))),
        grossDevelopmentValue: Math.max(0, Number(formGDV)),
        estimatedConstructionCost: Math.max(0, Number(formConstCost)),
        projectedProfitMargin: margin,
        permissibleFsi: Math.max(0.2, Math.min(25, Number(formFsi) || 2.5)),
        buildableLandPct: buildablePct,
        openSpacePct: openPct,
        taxOverrides: {
          ...(editing?.taxOverrides || {}),
          circleRatePerSqFt: Math.max(0, Number(formCircleRate) || 0)
        },
        phases
      };

      if (editing) {
        const res = await apiClient<{ success: boolean; project: RealEstateProject }>(
          `/api/real-estate/projects/${editing._id}`,
          { method: 'PUT', body: JSON.stringify(payload) }
        );
        if (res?.project) setProjects((prev) => prev.map((p) => (p._id === editing._id ? res.project : p)));
        showToast(`Updated project "${payload.name}".`);
      } else {
        const res = await apiClient<{ success: boolean; project: RealEstateProject }>(
          '/api/real-estate/projects',
          { method: 'POST', body: JSON.stringify(payload) }
        );
        if (res?.project) setProjects((prev) => [res.project, ...prev]);
        showToast(`Launched project "${payload.name}" in RERA portfolio.`);
      }
      setModalOpen(false);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to save project.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProject = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget.item;
    try {
      setDeleting(true);
      await apiClient(`/api/real-estate/projects/${target._id}`, { method: 'DELETE' });
      setProjects((prev) => prev.filter((p) => p._id !== target._id));
      setDeleteTarget(null);
      showToast(`Deleted project "${target.name}".`);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to delete project.'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handlePrintFeasibility = () => {
    if (!feasibilityRes) return;
    const ok = openPrintableHtml(
      'Developer Land & Project Feasibility Dossier',
      `<div class="doc-header">
        <div>
          <div class="doc-brand">PROJECT FEASIBILITY &amp; YIELD MODEL</div>
          <div class="doc-sub">Plot Area: ${escapeHtml(plotArea)} Sq.M · Sanctioned FSI: ${escapeHtml(fsi)}x</div>
        </div>
        <div class="doc-meta"><div>Margin: <span class="badge">${escapeHtml(feasibilityRes.profitMarginPct)}%</span></div></div>
      </div>
      <table>
        <thead><tr><th>Line Item</th><th class="text-right">Computed Value</th></tr></thead>
        <tbody>
          <tr><td>Plot Area (Sq.Ft)</td><td class="text-right">${escapeHtml(feasibilityRes.plotAreaSqFt.toLocaleString())} sq.ft</td></tr>
          <tr><td>Total Built-up Area</td><td class="text-right">${escapeHtml(feasibilityRes.totalBuiltUpAreaSqFt.toLocaleString())} sq.ft</td></tr>
          <tr><td>Saleable Carpet + Loading (${escapeHtml(loadingPct)}%)</td><td class="text-right">${escapeHtml(feasibilityRes.saleableAreaSqFt.toLocaleString())} sq.ft</td></tr>
          <tr><td>Gross Development Value (GDV)</td><td class="text-right">${escapeHtml(formatCompactMoney(feasibilityRes.grossDevelopmentValue, 'INR'))}</td></tr>
          <tr><td>Base Construction Cost</td><td class="text-right">${escapeHtml(formatCompactMoney(feasibilityRes.baseConstructionCost, 'INR'))}</td></tr>
          <tr><td>Approvals &amp; Statutory Premiums (${escapeHtml(approvalPct)}%)</td><td class="text-right">${escapeHtml(formatCompactMoney(feasibilityRes.approvalAndStatutoryCost, 'INR'))}</td></tr>
          <tr class="total-row"><td>Projected Net Profit</td><td class="text-right">${escapeHtml(formatCompactMoney(feasibilityRes.projectedProfit, 'INR'))} (${escapeHtml(feasibilityRes.profitMarginPct)}%)</td></tr>
        </tbody>
      </table>`
    );
    if (!ok) showToast('Popup blocked — enable popups to print dossier.', 'info');
  };

  const handleExportCsv = () => {
    exportSafeCsv(
      'developer-projects-portfolio',
      ['Project Code', 'Name', 'Jurisdiction', 'City', 'Location', 'Type', 'State RERA', 'FSI', 'Buildable %', 'Open %', 'Status', 'Total Units', 'Available Units', 'GDV', 'Margin %'],
      filteredProjects.map((p) => [
        p.projectCode,
        p.name,
        p.country,
        p.city,
        p.location,
        p.projectType,
        p.reraNumber || '',
        p.permissibleFsi ?? 2.5,
        p.buildableLandPct ?? 30,
        p.openSpacePct ?? 70,
        p.status,
        p.totalUnits,
        p.availableUnits,
        p.grossDevelopmentValue,
        p.projectedProfitMargin
      ])
    );
    showToast('Exported safe Projects CSV.');
  };

  return (
    <div className="p-4 sm:p-6 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
            <Building2 className="w-6 h-6 text-emerald-500 shrink-0" />
            Projects Portfolio, State RERA Registry &amp; Feasibility Engine
          </h1>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
            Multi-Phase Towers, RERA Escrow Permits, 30/70 FSI Ratio, and GDV Yield Simulator
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className={RE_PILL_BAR}>
            <button
              type="button"
              onClick={() => setActiveTab('portfolio')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                activeTab === 'portfolio' ? RE_PILL_ACTIVE : RE_PILL_IDLE
              }`}
            >
              Active Projects ({projects.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('feasibility')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                activeTab === 'feasibility' ? RE_PILL_ACTIVE : RE_PILL_IDLE
              }`}
            >
              Feasibility Simulator
            </button>
          </div>
          <button type="button" onClick={handleExportCsv} className={RE_BTN_SECONDARY}>
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button type="button" onClick={openCreateModal} className={RE_BTN_PRIMARY}>
            <Plus className="w-3.5 h-3.5" /> Launch New Project
          </button>
        </div>
      </div>

      {activeTab === 'portfolio' ? (
        <>
          <div className={`${RE_SURFACE} p-3.5 flex flex-col sm:flex-row gap-3`}>
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search project name, RERA ID, city or micro-market..."
                className={`${RE_INPUT} pl-9`}
              />
            </div>
            <div className={RE_PILL_BAR}>
              {(['all', 'IN'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCountryFilter(c)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    countryFilter === c ? RE_PILL_ACTIVE : RE_PILL_IDLE
                  }`}
                >
                  {c === 'all' ? 'All Projects' : 'India RERA'}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {[1, 2].map((n) => (
                <div key={n} className={`${RE_CARD} h-64 animate-pulse`} />
              ))}
            </div>
          ) : filteredProjects.length === 0 ? (
            <ReEmptyState
              icon={<Building2 className="w-5 h-5" />}
              title="No developer projects match filters"
              description="Register your first Indian State RERA development to manage towers, inventory, and milestones."
              action={
                <button type="button" onClick={openCreateModal} className={RE_BTN_PRIMARY}>
                  <Plus className="w-3.5 h-3.5" /> Launch Project
                </button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
              {filteredProjects.map((p) => {
                const currency = p.country === 'AE' ? 'AED' : 'INR';
                const soldUnits = Math.max(0, (p.totalUnits || 0) - (p.availableUnits || 0));
                const absorbedPct = p.totalUnits > 0 ? Math.round((soldUnits / p.totalUnits) * 100) : 0;

                return (
                  <div key={p._id} className={`${RE_CARD} p-5 flex flex-col justify-between gap-4`}>
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/[0.06] text-[10px] font-mono font-bold text-slate-700 dark:text-zinc-200">
                              {p.projectCode}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-[10px] font-bold">
                              {p.status}
                            </span>
                            <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                              {p.projectType}
                            </span>
                          </div>
                          <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-1.5 truncate">
                            {p.name}
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-zinc-400 flex items-center gap-1 mt-0.5">
                            <MapPin className="w-3.5 h-3.5 shrink-0" />
                            {p.location}
                            {p.city && !p.location.toLowerCase().includes(p.city.toLowerCase()) ? `, ${p.city}` : ''} ({p.country})
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button type="button" onClick={() => openEditModal(p)} className={RE_BTN_SECONDARY}>
                            <Edit3 className="w-3.5 h-3.5" /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={(e) => setDeleteTarget({ item: p, anchorEl: e.currentTarget })}
                            aria-label={`Delete ${p.name}`}
                            className="p-2 rounded-xl border border-rose-200/80 dark:border-rose-500/25 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {p.reraNumber && (
                        <div className="px-3 py-1.5 rounded-xl bg-emerald-500/[0.08] border border-emerald-500/20 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                          RERA Registration: {p.reraNumber}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-zinc-300 px-1">
                        <span>
                          FSI <strong className="text-slate-900 dark:text-white">{p.permissibleFsi ?? 2.5}x</strong>, Land Use{' '}
                          <strong className="text-slate-900 dark:text-white">
                            {p.buildableLandPct ?? 30}%
                          </strong>{' '}
                          Buildable /{' '}
                          <strong className="text-slate-900 dark:text-white">
                            {p.openSpacePct ?? 70}%
                          </strong>{' '}
                          Open
                        </span>
                        <span className="text-slate-500 dark:text-zinc-400">
                          {[
                            p.statutoryApprovals?.layoutApprovalNo || p.statutoryApprovals?.reraVerified
                              ? 'Layout Approved'
                              : 'Layout Pending',
                            p.statutoryApprovals?.ccVerified ? 'CC Issued' : 'CC Pending',
                            p.statutoryApprovals?.ocVerified ? 'OC Received' : null
                          ]
                            .filter(Boolean)
                            .join(' / ')}
                          {p.taxOverrides?.circleRatePerSqFt
                            ? ` / Circle ₹${p.taxOverrides.circleRatePerSqFt.toLocaleString('en-IN')}`
                            : ''}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-[#111216] border border-slate-200/70 dark:border-white/[0.06]">
                        <div>
                          <p className="text-[10px] text-slate-500 dark:text-zinc-400">Projected GDV</p>
                          <p className="text-sm font-extrabold text-slate-900 dark:text-white mt-0.5">
                            {formatCompactMoney(p.grossDevelopmentValue || 0, currency)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-slate-500 dark:text-zinc-400">Net Margin</p>
                          <p className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">
                            {p.projectedProfitMargin || 0}%
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-slate-500 dark:text-zinc-400">Inventory</p>
                          <p className="text-sm font-extrabold text-slate-900 dark:text-white mt-0.5">
                            {p.availableUnits}/{p.totalUnits} Open
                          </p>
                        </div>
                      </div>

                      {/* Absorption Meter */}
                      <div>
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <span className="text-slate-500 dark:text-zinc-400">
                            Sales Velocity Absorption ({soldUnits} Booked)
                          </span>
                          <span className="font-bold text-slate-800 dark:text-zinc-200">{absorbedPct}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-100 dark:bg-white/[0.07] overflow-hidden">
                          <div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: `${absorbedPct}%` }} />
                        </div>
                      </div>

                      {p.phases && p.phases.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {p.phases.map((ph, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/[0.05] text-[10px] font-semibold text-slate-700 dark:text-zinc-300"
                            >
                              <Layers className="w-3 h-3 text-emerald-500" />
                              {ph.phaseName} ({ph.towerName} · {ph.completionTarget})
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className={`${RE_CARD} p-5 space-y-4`}>
            <div className="flex items-center gap-2">
              <Calculator className="w-5 h-5 text-emerald-500" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Land &amp; FSI Inputs</h2>
            </div>

            <div className="space-y-3">
              <div>
                <label className={RE_LABEL}>Plot Area (Sq. Meters)</label>
                <input
                  type="number"
                  min={50}
                  value={plotArea}
                  onChange={(e) => setPlotArea(Number(e.target.value))}
                  className={RE_INPUT}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={RE_LABEL}>Permissible FSI</label>
                  <input
                    type="number"
                    step={0.1}
                    min={0.2}
                    max={25}
                    value={fsi}
                    onChange={(e) => setFsi(Number(e.target.value))}
                    className={RE_INPUT}
                  />
                </div>
                <div>
                  <label className={RE_LABEL}>Loading Margin %</label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={loadingPct}
                    onChange={(e) => setLoadingPct(Number(e.target.value))}
                    className={RE_INPUT}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={RE_LABEL}>Avg Rate / Sq.Ft</label>
                  <input
                    type="number"
                    min={100}
                    value={sellingRate}
                    onChange={(e) => setSellingRate(Number(e.target.value))}
                    className={RE_INPUT}
                  />
                </div>
                <div>
                  <label className={RE_LABEL}>Const Cost / Sq.Ft</label>
                  <input
                    type="number"
                    min={100}
                    value={constCostRate}
                    onChange={(e) => setConstCostRate(Number(e.target.value))}
                    className={RE_INPUT}
                  />
                </div>
              </div>
              <div>
                <label className={RE_LABEL}>Statutory Approval Premium (%)</label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={approvalPct}
                  onChange={(e) => setApprovalPct(Number(e.target.value))}
                  className={RE_INPUT}
                />
              </div>
              <button
                type="button"
                onClick={() => handleCalculateFeasibility(false)}
                disabled={calculating}
                className={`${RE_BTN_PRIMARY} w-full`}
              >
                <TrendingUp className="w-3.5 h-3.5" />
                {calculating ? 'Computing...' : 'Run Feasibility Model'}
              </button>
            </div>
          </div>

          <div className={`lg:col-span-2 ${RE_CARD} p-5 space-y-5`}>
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Proforma Yield Output</h2>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Bounds-validated financial feasibility report ready for lender / equity desk
                </p>
              </div>
              {feasibilityRes && (
                <button type="button" onClick={handlePrintFeasibility} className={RE_BTN_SECONDARY}>
                  <FileSpreadsheet className="w-3.5 h-3.5" /> Print Dossier
                </button>
              )}
            </div>

            {feasibilityRes && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#111216] border border-slate-200/70 dark:border-white/[0.06]">
                  <p className="text-xs font-semibold text-slate-500 dark:text-zinc-400">Saleable Area</p>
                  <p className="text-xl font-extrabold text-slate-900 dark:text-white mt-1">
                    {feasibilityRes.saleableAreaSqFt.toLocaleString()} Sq.Ft
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                    Built-up: {feasibilityRes.totalBuiltUpAreaSqFt.toLocaleString()} Sq.Ft
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#111216] border border-slate-200/70 dark:border-white/[0.06]">
                  <p className="text-xs font-semibold text-slate-500 dark:text-zinc-400">Top-Line GDV</p>
                  <p className="text-xl font-extrabold text-slate-900 dark:text-white mt-1">
                    {formatCompactMoney(feasibilityRes.grossDevelopmentValue, 'INR')}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                    Dev Cost: {formatCompactMoney(feasibilityRes.totalDevelopmentCost, 'INR')}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    Projected Net Profit
                  </p>
                  <p className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
                    {formatCompactMoney(feasibilityRes.projectedProfit, 'INR')}
                  </p>
                  <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 mt-0.5">
                    {feasibilityRes.profitMarginPct}% EBIDTA Margin
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create/Edit Project Modal */}
      <ReModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Project: ${editing.name}` : 'Launch New Developer Project'}
        subtitle="Indian State RERA configuration and financial baseline"
        maxWidthClass="max-w-2xl"
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className={RE_BTN_SECONDARY}>
              Cancel
            </button>
            <button type="submit" form="project-form" disabled={saving} className={RE_BTN_PRIMARY}>
              <CheckCircle2 className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : editing ? 'Save Project' : 'Launch Project'}
            </button>
          </>
        }
      >
        <form id="project-form" onSubmit={handleSaveProject} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className={RE_LABEL}>Project Name *</label>
              <input
                type="text"
                required
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="e.g. Skyline Aurelia Residences"
                className={RE_INPUT}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Project Code</label>
              <input
                type="text"
                value={formCode}
                onChange={(e) => setFormCode(e.target.value)}
                className={RE_INPUT}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={RE_LABEL}>Jurisdiction</label>
              <input
                type="text"
                readOnly
                value="India (State RERA)"
                className={`${RE_INPUT} opacity-80`}
              />
            </div>
            <div>
              <label className={RE_LABEL}>City</label>
              <input
                type="text"
                value={formCity}
                onChange={(e) => setFormCity(e.target.value)}
                className={RE_INPUT}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Micro-Market *</label>
              <input
                type="text"
                required
                value={formLocation}
                onChange={(e) => setFormLocation(e.target.value)}
                className={RE_INPUT}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={RE_LABEL}>Project Category</label>
              <select
                value={formType}
                onChange={(e) => setFormType(e.target.value as RealEstateProject['projectType'])}
                className={RE_INPUT}
              >
                <option value="Residential">Residential</option>
                <option value="Commercial">Commercial</option>
                <option value="Mixed-Use">Mixed-Use</option>
                <option value="Plotted">Plotted</option>
              </select>
            </div>
            <div>
              <label className={RE_LABEL}>Execution Status</label>
              <select
                value={formStatus}
                onChange={(e) => setFormStatus(e.target.value as RealEstateProject['status'])}
                className={RE_INPUT}
              >
                <option value="Pre-Launch">Pre-Launch</option>
                <option value="Under Construction">Under Construction</option>
                <option value="Ready to Move">Ready to Move</option>
              </select>
            </div>
            <div>
              <label className={RE_LABEL}>State RERA Permit</label>
              <input
                type="text"
                value={formRera}
                onChange={(e) => setFormRera(e.target.value)}
                className={RE_INPUT}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className={RE_LABEL}>Permissible FSI</label>
              <input
                type="number"
                step={0.1}
                min={0.2}
                max={25}
                value={formFsi}
                onChange={(e) => setFormFsi(Number(e.target.value))}
                className={RE_INPUT}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Buildable Land %</label>
              <input
                type="number"
                min={5}
                max={95}
                value={formBuildablePct}
                onChange={(e) => {
                  const v = Math.max(5, Math.min(95, Number(e.target.value)));
                  setFormBuildablePct(v);
                  setFormOpenSpacePct(100 - v);
                }}
                className={RE_INPUT}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Open Space %</label>
              <input
                type="number"
                min={5}
                max={95}
                value={formOpenSpacePct}
                onChange={(e) => {
                  const v = Math.max(5, Math.min(95, Number(e.target.value)));
                  setFormOpenSpacePct(v);
                  setFormBuildablePct(100 - v);
                }}
                className={RE_INPUT}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Circle Rate / SqFt (₹)</label>
              <input
                type="number"
                min={0}
                value={formCircleRate}
                onChange={(e) => setFormCircleRate(Number(e.target.value))}
                className={RE_INPUT}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className={RE_LABEL}>Total Units</label>
              <input
                type="number"
                min={1}
                value={formTotalUnits}
                onChange={(e) => setFormTotalUnits(Number(e.target.value))}
                className={RE_INPUT}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Available Units</label>
              <input
                type="number"
                min={0}
                value={formAvailUnits}
                onChange={(e) => setFormAvailUnits(Number(e.target.value))}
                className={RE_INPUT}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Projected GDV</label>
              <input
                type="number"
                min={0}
                value={formGDV}
                onChange={(e) => setFormGDV(Number(e.target.value))}
                className={RE_INPUT}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Est. Cost</label>
              <input
                type="number"
                min={0}
                value={formConstCost}
                onChange={(e) => setFormConstCost(Number(e.target.value))}
                className={RE_INPUT}
              />
            </div>
          </div>

          <div>
            <label className={RE_LABEL}>Towers (comma separated)</label>
            <input
              type="text"
              value={formTowersCsv}
              onChange={(e) => setFormTowersCsv(e.target.value)}
              className={RE_INPUT}
            />
          </div>
        </form>
      </ReModal>

      <ReConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Project"
        description={`Remove "${deleteTarget?.item.name}" (${deleteTarget?.item.projectCode}) from your RERA project directory?`}
        confirmLabel="Delete Project"
        destructive
        loading={deleting}
        anchorEl={deleteTarget?.anchorEl ?? null}
        onConfirm={handleDeleteProject}
        onCancel={() => setDeleteTarget(null)}
      />

      <ReToastBanner toast={toast} onClose={clearToast} />
    </div>
  );
};
