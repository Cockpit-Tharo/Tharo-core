'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiClient } from '@/lib/api';
import { CostSheetBreakdown, RealEstateProject, RealEstateUnit, UnitStatus } from '@/types/realEstate';
import {
  Building2,
  Calculator,
  CheckCircle2,
  Clock,
  Compass,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Grid3X3,
  Layers,
  LayoutGrid,
  Lock,
  Plus,
  Printer,
  Search,
  Share2,
  Trash2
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
  formatHoldCountdown,
  formatMoney,
  openPrintableHtml
} from '../shared/realEstateUtils';

export const RealEstateInventoryView: React.FC = () => {
  const { toast, showToast, clearToast } = useReToast();
  const [units, setUnits] = useState<RealEstateUnit[]>([]);
  const [projects, setProjects] = useState<RealEstateProject[]>([]);
  const [loading, setLoading] = useState(true);

  const [viewMode, setViewMode] = useState<'cards' | 'stacking'>('cards');
  const [searchQuery, setSearchQuery] = useState('');
  const [projectFilter, setProjectFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Lightweight live countdown clock ONLY active when held units exist
  const [nowMs, setNowMs] = useState(() => Date.now());
  const hasHeldUnits = useMemo(
    () => units.some((u) => u.status === 'Held' && Boolean(u.holdExpiresAt)),
    [units]
  );

  useEffect(() => {
    if (!hasHeldUnits) return;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [hasHeldUnits]);

  // Create / Edit Unit Modal
  const [unitModalOpen, setUnitModalOpen] = useState(false);
  const [editingUnit, setEditingUnit] = useState<RealEstateUnit | null>(null);
  const [savingUnit, setSavingUnit] = useState(false);
  const [unitForm, setUnitForm] = useState({
    projectId: 'PRJ-MUM-01',
    projectName: 'Skyline Elysium Towers',
    unitNumber: '',
    tower: 'Tower A',
    floor: 12,
    unitType: '3BHK' as RealEstateUnit['unitType'],
    carpetAreaSqFt: 1450,
    superBuiltUpSqFt: 1920,
    facing: 'Sea View' as RealEstateUnit['facing'],
    baseRatePerSqFt: 35000,
    floorRisePerSqFt: 150,
    plcCharge: 500000,
    carParkingCost: 1200000,
    currency: 'INR' as 'INR' | 'AED'
  });

  // Bulk Tower Floor Generator Modal
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [generatingBulk, setGeneratingBulk] = useState(false);
  const [bulkForm, setBulkForm] = useState({
    projectId: 'PRJ-MUM-01',
    projectName: 'Skyline Elysium Towers',
    tower: 'Tower C',
    prefix: 'C',
    startFloor: 15,
    endFloor: 18,
    unitsPerFloor: 4,
    unitType: '3BHK' as RealEstateUnit['unitType'],
    carpetAreaSqFt: 1480,
    baseRatePerSqFt: 34000,
    floorRisePerSqFt: 150,
    plcCharge: 300000,
    carParkingCost: 1000000,
    currency: 'INR' as 'INR' | 'AED'
  });

  // Atomic Lock / Status Modal
  const [statusUnit, setStatusUnit] = useState<RealEstateUnit | null>(null);
  const [nextStatus, setNextStatus] = useState<UnitStatus>('Held');
  const [holdBuyerName, setHoldBuyerName] = useState('');
  const [holdAgentName, setHoldAgentName] = useState('Aarav Mehta');
  const [holdMinutes, setHoldMinutes] = useState(120);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Share Micro-Listing Modal
  const [shareUnit, setShareUnit] = useState<RealEstateUnit | null>(null);
  const [sharePreview, setSharePreview] = useState<{ publicUrl: string; messageText: string } | null>(null);

  // Statutory Cost Sheet Modal
  const [costUnit, setCostUnit] = useState<RealEstateUnit | null>(null);
  const [costSheet, setCostSheet] = useState<CostSheetBreakdown | null>(null);
  const [discountInput, setDiscountInput] = useState(0);
  const [calcLoading, setCalcLoading] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<RealEstateUnit | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchData = useCallback(async (showSpinner = true) => {
    try {
      if (showSpinner) setLoading(true);
      const [unitRes, prjRes] = await Promise.all([
        apiClient<{ success: boolean; units: RealEstateUnit[] }>('/api/real-estate/inventory'),
        apiClient<{ success: boolean; projects: RealEstateProject[] }>('/api/real-estate/projects').catch(() => ({
          success: true,
          projects: [] as RealEstateProject[]
        }))
      ]);
      if (unitRes?.units) setUnits(unitRes.units);
      if (prjRes?.projects) setProjects(prjRes.projects);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load inventory ledger.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void Promise.resolve().then(() => fetchData(false));
  }, [fetchData]);

  const projectNames = useMemo(() => {
    const s = new Set<string>();
    projects.forEach((p) => s.add(p.name));
    units.forEach((u) => s.add(u.projectName));
    return Array.from(s);
  }, [projects, units]);

  const filteredUnits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return units.filter((u) => {
      if (projectFilter !== 'all' && u.projectName !== projectFilter) return false;
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (q) {
        const hay = `${u.unitNumber} ${u.projectName} ${u.tower} ${u.unitType} ${u.facing} ${u.heldByBuyerName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [units, projectFilter, statusFilter, searchQuery]);

  // Group units by Tower -> Floor descending for Visual Floor Stacking Matrix
  const stackingByTower = useMemo(() => {
    const towers: Record<string, Record<number, RealEstateUnit[]>> = {};
    for (const u of filteredUnits) {
      const tKey = `${u.projectName} · ${u.tower}`;
      if (!towers[tKey]) towers[tKey] = {};
      const fl = Number(u.floor) || 1;
      if (!towers[tKey][fl]) towers[tKey][fl] = [];
      towers[tKey][fl].push(u);
    }
    return Object.entries(towers).map(([towerLabel, floorsMap]) => ({
      towerLabel,
      floors: Object.keys(floorsMap)
        .map(Number)
        .sort((a, b) => b - a)
        .map((floorNum) => ({
          floorNum,
          units: floorsMap[floorNum].sort((a, b) => a.unitNumber.localeCompare(b.unitNumber))
        }))
    }));
  }, [filteredUnits]);

  const openCreateUnit = () => {
    const prj = projects[0];
    setEditingUnit(null);
    setUnitForm({
      projectId: prj?.projectCode || 'PRJ-MUM-01',
      projectName: prj?.name || 'Skyline Elysium Towers',
      unitNumber: '',
      tower: prj?.phases?.[0]?.towerName || 'Tower A',
      floor: 18,
      unitType: '3BHK',
      carpetAreaSqFt: 1450,
      superBuiltUpSqFt: 1920,
      facing: 'Sea View',
      baseRatePerSqFt: 35000,
      floorRisePerSqFt: 150,
      plcCharge: 500000,
      carParkingCost: 1200000,
      currency: prj?.country === 'AE' ? 'AED' : 'INR'
    });
    setUnitModalOpen(true);
  };

  const openEditUnit = (u: RealEstateUnit) => {
    setEditingUnit(u);
    setUnitForm({
      projectId: u.projectId,
      projectName: u.projectName,
      unitNumber: u.unitNumber,
      tower: u.tower,
      floor: u.floor,
      unitType: u.unitType,
      carpetAreaSqFt: u.carpetAreaSqFt,
      superBuiltUpSqFt: u.superBuiltUpSqFt,
      facing: u.facing,
      baseRatePerSqFt: u.baseRatePerSqFt,
      floorRisePerSqFt: u.floorRisePerSqFt,
      plcCharge: u.plcCharge,
      carParkingCost: u.carParkingCost,
      currency: u.currency
    });
    setUnitModalOpen(true);
  };

  const handleSaveUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unitForm.unitNumber.trim() || !unitForm.projectName.trim()) {
      showToast('Unit number and project name are required.', 'error');
      return;
    }
    try {
      setSavingUnit(true);
      const totalAgreementValue = Math.round(
        unitForm.carpetAreaSqFt *
          (unitForm.baseRatePerSqFt + Math.max(0, unitForm.floor - 1) * unitForm.floorRisePerSqFt) +
          unitForm.plcCharge +
          unitForm.carParkingCost
      );
      const payload = { ...unitForm, totalAgreementValue };
      if (editingUnit) {
        const res = await apiClient<{ success: boolean; unit: RealEstateUnit }>(
          `/api/real-estate/inventory/${editingUnit._id}`,
          { method: 'PUT', body: JSON.stringify(payload) }
        );
        if (res?.unit) setUnits((prev) => prev.map((u) => (u._id === editingUnit._id ? res.unit : u)));
        showToast(`Updated Unit ${unitForm.unitNumber}.`);
      } else {
        const res = await apiClient<{ success: boolean; unit: RealEstateUnit }>('/api/real-estate/inventory', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        if (res?.unit) setUnits((prev) => [res.unit, ...prev]);
        showToast(`Added Unit ${unitForm.unitNumber} to inventory.`);
      }
      setUnitModalOpen(false);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to save unit.'), 'error');
    } finally {
      setSavingUnit(false);
    }
  };

  const handleBulkGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setGeneratingBulk(true);
      const res = await apiClient<{ success: boolean; count: number; units: RealEstateUnit[] }>(
        '/api/real-estate/inventory/bulk-generate',
        { method: 'POST', body: JSON.stringify(bulkForm) }
      );
      if (res?.units) {
        setUnits((prev) => [...res.units, ...prev]);
        showToast(`Generated ${res.count} stacked floor units in ${bulkForm.tower}!`);
      }
      setBulkModalOpen(false);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Bulk tower generation failed.'), 'error');
    } finally {
      setGeneratingBulk(false);
    }
  };

  const openStatusModal = (u: RealEstateUnit) => {
    setStatusUnit(u);
    setNextStatus(u.status === 'Available' ? 'Held' : 'Available');
    setHoldBuyerName(u.heldByBuyerName || '');
    setHoldAgentName(u.heldByAgentName || 'Aarav Mehta');
    setHoldMinutes(120);
  };

  const handleStatusUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusUnit) return;
    try {
      setUpdatingStatus(true);
      const res = await apiClient<{ success: boolean; unit: RealEstateUnit }>(
        `/api/real-estate/inventory/${statusUnit._id}/status`,
        {
          method: 'PUT',
          body: JSON.stringify({
            status: nextStatus,
            buyerName: holdBuyerName.trim() || 'Walk-in Buyer',
            agentName: holdAgentName.trim() || 'Sales Desk',
            holdDurationMinutes: holdMinutes
          })
        }
      );
      if (res?.unit) {
        setUnits((prev) => prev.map((u) => (u._id === statusUnit._id ? res.unit : u)));
      }
      setStatusUnit(null);
      showToast(`Unit ${statusUnit.unitNumber} transitioned to "${nextStatus}".`);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Status lock transition rejected (check active hold conflict).'), 'error');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleOpenShare = async (u: RealEstateUnit) => {
    setShareUnit(u);
    const prjSlug = u.projectSlug || u.projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    const fallbackUrl = `${origin}/p/${prjSlug}/${u.unitNumber}`;
    try {
      const res = await apiClient<{
        success: boolean;
        shareData?: { publicUrl?: string; whatsappText?: string };
      }>(`/api/real-estate/units/${u._id}/share-preview`);
      setSharePreview({
        publicUrl: fallbackUrl,
        messageText:
          res?.shareData?.whatsappText ||
          `Explore Unit ${u.unitNumber} (${u.unitType} · ${u.carpetAreaSqFt} sq.ft) at ${u.projectName}: ${fallbackUrl}`
      });
    } catch {
      setSharePreview({
        publicUrl: fallbackUrl,
        messageText: `Explore Unit ${u.unitNumber} at ${u.projectName}: ${fallbackUrl}`
      });
    }
  };

  const calculateUnitCostSheet = async (u: RealEstateUnit, discountAmount: number) => {
    try {
      setCalcLoading(true);
      const res = await apiClient<{ success: boolean; costSheet: CostSheetBreakdown }>(
        '/api/real-estate/calculate-cost-sheet',
        {
          method: 'POST',
          body: JSON.stringify({
            unitNumber: u.unitNumber,
            projectName: u.projectName,
            tower: u.tower,
            floor: u.floor,
            carpetAreaSqFt: u.carpetAreaSqFt,
            baseRatePerSqFt: u.baseRatePerSqFt,
            floorRisePerSqFt: u.floorRisePerSqFt,
            plcCharge: u.plcCharge,
            carParkingCost: u.carParkingCost,
            discountAmount,
            country: u.currency === 'AED' ? 'AE' : 'IN'
          })
        }
      );
      if (res?.costSheet) setCostSheet(res.costSheet);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to compute Cost Sheet.'), 'error');
    } finally {
      setCalcLoading(false);
    }
  };

  const openCostSheetModal = (u: RealEstateUnit) => {
    setCostUnit(u);
    setDiscountInput(0);
    calculateUnitCostSheet(u, 0);
  };

  const handlePrintCostSheet = () => {
    if (!costSheet) return;
    const scheduleRows = (costSheet.paymentSchedule || [])
      .map(
        (s) =>
          `<tr><td>${escapeHtml(s.milestone)}</td><td class="text-right">${escapeHtml(s.percentage)}%</td><td class="text-right">${escapeHtml(formatMoney(s.amount, costSheet.currency))}</td></tr>`
      )
      .join('');
    const ok = openPrintableHtml(
      `Statutory Cost Sheet · ${costSheet.unitNumber}`,
      `<div class="doc-header">
        <div>
          <div class="doc-brand">STATUTORY UNIT COST SHEET</div>
          <div class="doc-sub">${escapeHtml(costSheet.projectName)} · ${escapeHtml(costSheet.tower)} · Unit ${escapeHtml(costSheet.unitNumber)}</div>
        </div>
        <div class="doc-meta"><div>RERA Carpet: <strong>${escapeHtml(costSheet.carpetAreaSqFt)} Sq.Ft</strong></div></div>
      </div>
      <table>
        <thead><tr><th>Consideration Component</th><th class="text-right">Amount (${escapeHtml(costSheet.currency)})</th></tr></thead>
        <tbody>
          <tr><td>Basic Unit Value</td><td class="text-right">${escapeHtml(formatMoney(costSheet.basePrice, costSheet.currency))}</td></tr>
          <tr><td>Floor Rise Escalation</td><td class="text-right">${escapeHtml(formatMoney(costSheet.floorRise, costSheet.currency))}</td></tr>
          <tr><td>Preferential Location Charge (PLC)</td><td class="text-right">${escapeHtml(formatMoney(costSheet.plcCharge, costSheet.currency))}</td></tr>
          <tr><td>Covered Car Parking Right</td><td class="text-right">${escapeHtml(formatMoney(costSheet.carParkingCost, costSheet.currency))}</td></tr>
          ${
            (costSheet.discountAmount || 0) > 0
              ? `<tr><td>Promotional Benefit / Discount</td><td class="text-right">-${escapeHtml(formatMoney(costSheet.discountAmount || 0, costSheet.currency))}</td></tr>`
              : ''
          }
          <tr><td><strong>Net Agreement Value</strong></td><td class="text-right"><strong>${escapeHtml(formatMoney(costSheet.netAgreementValue, costSheet.currency))}</strong></td></tr>
          ${costSheet.statutoryCharges
            .map(
              (c) => `<tr><td>${escapeHtml(c.label)}</td><td class="text-right">${escapeHtml(formatMoney(c.amount, costSheet.currency))}</td></tr>`
            )
            .join('')}
          ${costSheet.otherCharges
            .map(
              (c) => `<tr><td>${escapeHtml(c.label)}</td><td class="text-right">${escapeHtml(formatMoney(c.amount, costSheet.currency))}</td></tr>`
            )
            .join('')}
          <tr class="total-row"><td>All-Inclusive Acquisition Cost</td><td class="text-right">${escapeHtml(formatMoney(costSheet.grandTotal, costSheet.currency))}</td></tr>
        </tbody>
      </table>
      ${
        scheduleRows
          ? `<div class="section-title">Construction-Linked Payment Schedule (CLP)</div>
             <table><thead><tr><th>Stage Milestone</th><th class="text-right">Call %</th><th class="text-right">Payable</th></tr></thead><tbody>${scheduleRows}</tbody></table>`
          : ''
      }`
    );
    if (!ok) showToast('Popup blocked — enable popups to print Cost Sheet.', 'info');
  };

  const handleDeleteUnit = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await apiClient(`/api/real-estate/inventory/${deleteTarget._id}`, { method: 'DELETE' });
      setUnits((prev) => prev.filter((u) => u._id !== deleteTarget._id));
      setDeleteTarget(null);
      showToast(`Deleted Unit ${deleteTarget.unitNumber}.`);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to delete unit.'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleExportCsv = () => {
    exportSafeCsv(
      'developer-unit-inventory',
      ['Project', 'Tower', 'Floor', 'Unit No', 'Config', 'Carpet SqFt', 'Facing', 'Status', 'Total Value', 'Currency', 'Held Buyer'],
      filteredUnits.map((u) => [
        u.projectName,
        u.tower,
        u.floor,
        u.unitNumber,
        u.unitType,
        u.carpetAreaSqFt,
        u.facing,
        u.status,
        u.totalAgreementValue,
        u.currency,
        u.heldByBuyerName || ''
      ])
    );
    showToast('Exported safe Unit Inventory CSV.');
  };

  const statusColorClass = (st: UnitStatus) => {
    switch (st) {
      case 'Available':
        return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30';
      case 'Held':
        return 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30';
      case 'Reserved':
        return 'bg-sky-500/15 text-sky-700 dark:text-sky-400 border-sky-500/30';
      default:
        return 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30';
    }
  };

  return (
    <div className="p-4 sm:p-6 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
            <Grid3X3 className="w-6 h-6 text-emerald-500 shrink-0" />
            Tower Inventory Matrix, Atomic Hold Locks &amp; Cost Sheets
          </h1>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
            Visual Floor Stacking · Concurrent Lock Conflict Shield · Statutory Cost Sheet &amp; WhatsApp Micro-Listings
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className={RE_PILL_BAR}>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                viewMode === 'cards' ? RE_PILL_ACTIVE : RE_PILL_IDLE
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Cards
            </button>
            <button
              type="button"
              onClick={() => setViewMode('stacking')}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                viewMode === 'stacking' ? RE_PILL_ACTIVE : RE_PILL_IDLE
              }`}
            >
              <Layers className="w-3.5 h-3.5" /> Stacking Plan
            </button>
          </div>
          <button type="button" onClick={handleExportCsv} className={RE_BTN_SECONDARY}>
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button type="button" onClick={() => setBulkModalOpen(true)} className={RE_BTN_SECONDARY}>
            <Layers className="w-3.5 h-3.5 text-emerald-500" /> Bulk Floor Gen
          </button>
          <button type="button" onClick={openCreateUnit} className={RE_BTN_PRIMARY}>
            <Plus className="w-3.5 h-3.5" /> Add Unit
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className={`${RE_SURFACE} p-3.5 grid grid-cols-1 md:grid-cols-4 gap-3`}>
        <div className="relative md:col-span-2">
          <Search className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search unit #, tower, project, facing, buyer hold..."
            className={`${RE_INPUT} pl-9`}
          />
        </div>
        <select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} className={RE_INPUT}>
          <option value="all">All Projects</option>
          {projectNames.map((n) => (
            <option key={n} value={n}>{n}</option>
          ))}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={RE_INPUT}>
          <option value="all">All Unit Statuses</option>
          <option value="Available">Available</option>
          <option value="Held">Held (Timed Lock)</option>
          <option value="Reserved">Reserved</option>
          <option value="Booked">Booked</option>
          <option value="Sold">Sold</option>
        </select>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className={`${RE_CARD} h-52 animate-pulse`} />
          ))}
        </div>
      ) : filteredUnits.length === 0 ? (
        <ReEmptyState
          icon={<Building2 className="w-5 h-5" />}
          title="No units match inventory filters"
          description="Add individual residences or run Bulk Floor Generation to populate tower stacking plans."
          action={
            <button type="button" onClick={() => setBulkModalOpen(true)} className={RE_BTN_PRIMARY}>
              <Layers className="w-3.5 h-3.5" /> Bulk Generate Floors
            </button>
          }
        />
      ) : viewMode === 'stacking' ? (
        <div className="space-y-6">
          {stackingByTower.map(({ towerLabel, floors }) => (
            <div key={towerLabel} className={`${RE_CARD} p-5 space-y-4`}>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-white/[0.06] pb-3">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-emerald-500" />
                  {towerLabel}
                </h2>
                <div className="flex items-center gap-3 text-[10px] font-bold">
                  <span className="text-emerald-600 dark:text-emerald-400">● Available</span>
                  <span className="text-amber-600 dark:text-amber-400">● Held</span>
                  <span className="text-rose-600 dark:text-rose-400">● Booked / Sold</span>
                </div>
              </div>

              <div className="space-y-2.5">
                {floors.map(({ floorNum, units: rowUnits }) => (
                  <div key={floorNum} className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <div className="w-20 shrink-0 text-[11px] font-mono font-bold text-slate-500 dark:text-zinc-400">
                      Floor {floorNum}
                    </div>
                    <div className="flex-1 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-2">
                      {rowUnits.map((u) => {
                        const countdown = u.status === 'Held' ? formatHoldCountdown(u.holdExpiresAt, nowMs) : null;
                        return (
                          <button
                            key={u._id}
                            type="button"
                            onClick={() => openCostSheetModal(u)}
                            className={`p-2.5 rounded-xl border text-left transition-all hover:scale-[1.01] cursor-pointer ${statusColorClass(
                              u.status
                            )}`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-mono font-extrabold text-xs">{u.unitNumber}</span>
                              <span className="text-[10px] font-bold">{u.unitType}</span>
                            </div>
                            <div className="text-[10px] font-semibold opacity-90 mt-1">
                              {formatCompactMoney(u.totalAgreementValue, u.currency)}
                            </div>
                            {countdown && (
                              <div className="text-[9px] font-mono font-bold mt-0.5 flex items-center gap-0.5">
                                <Clock className="w-2.5 h-2.5" /> {countdown}
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredUnits.map((u) => {
            const countdown = u.status === 'Held' ? formatHoldCountdown(u.holdExpiresAt, nowMs) : null;
            return (
              <div key={u._id} className={`${RE_CARD} p-4 sm:p-5 flex flex-col justify-between gap-3.5`}>
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/[0.06] text-[10px] font-mono font-bold text-slate-700 dark:text-zinc-200 shrink-0 whitespace-nowrap">
                          {u.tower} · Fl {u.floor}
                        </span>
                        <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 truncate">
                          {u.projectName}
                        </span>
                      </div>
                      <h3 className="text-base font-extrabold text-slate-900 dark:text-white mt-1.5">
                        Unit {u.unitNumber} · {u.unitType}
                      </h3>
                    </div>

                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${statusColorClass(u.status)}`}>
                      {u.status}
                    </span>
                  </div>

                  {countdown && (
                    <div className="px-2.5 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[11px] font-semibold text-amber-700 dark:text-amber-400 flex items-center justify-between">
                      <span>Held for {u.heldByBuyerName || 'Buyer'}</span>
                      <span className="font-mono font-bold flex items-center gap-1">
                        <Clock className="w-3 h-3" /> {countdown}
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-[#111216] border border-slate-200/70 dark:border-white/[0.06] text-center">
                    <div>
                      <p className="text-[10px] text-slate-500 dark:text-zinc-400">RERA Carpet</p>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">{u.carpetAreaSqFt} sq.ft</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500 dark:text-zinc-400">Facing</p>
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{u.facing}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500 dark:text-zinc-400">Consideration</p>
                      <p className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                        {formatCompactMoney(u.totalAgreementValue, u.currency)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-slate-100 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-1.5">
                  <button
                    type="button"
                    onClick={() => openCostSheetModal(u)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-[11px] font-bold cursor-pointer"
                  >
                    <Calculator className="w-3.5 h-3.5" /> Cost Sheet
                  </button>

                  <div className="flex items-center gap-1">
                    {u.vastu?.complianceScore ? (
                      <a
                        href={`/developer/vastu?mode=analysis&unitId=${encodeURIComponent(u._id)}`}
                        title={`VastuFlow Score: ${u.vastu.complianceScore}% (${u.vastu.grade || 'Verified'}) — Re-open Vastu Audit`}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-amber-500/12 border border-amber-500/25 text-amber-700 dark:text-amber-300 text-[10px] font-bold hover:bg-amber-500/20"
                      >
                        <Compass className="w-3 h-3" />
                        {u.vastu.complianceScore}%
                      </a>
                    ) : (
                      <a
                        href={`/developer/vastu?mode=analysis&unitId=${encodeURIComponent(u._id)}`}
                        title="Open VastuFlow Analysis for this Unit"
                        className="p-1.5 rounded-xl border border-amber-200/80 dark:border-amber-500/25 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10"
                      >
                        <Compass className="w-3.5 h-3.5" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => openStatusModal(u)}
                      title="Hold Lock / Change Status"
                      className="p-1.5 rounded-xl border border-slate-200 dark:border-white/[0.1] text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenShare(u)}
                      title="Share Micro-Listing"
                      className="p-1.5 rounded-xl border border-slate-200 dark:border-white/[0.1] text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditUnit(u)}
                      title="Edit Unit"
                      className="p-1.5 rounded-xl border border-slate-200 dark:border-white/[0.1] text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(u)}
                      title="Delete Unit"
                      className="p-1.5 rounded-xl border border-rose-200/80 dark:border-rose-500/25 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Unit Modal */}
      <ReModal
        open={unitModalOpen}
        onClose={() => setUnitModalOpen(false)}
        title={editingUnit ? `Edit Unit ${editingUnit.unitNumber}` : 'Add Tower Inventory Unit'}
        subtitle="RERA Carpet Area & Floor-Rise Valuation"
        footer={
          <>
            <button type="button" onClick={() => setUnitModalOpen(false)} className={RE_BTN_SECONDARY}>Cancel</button>
            <button type="submit" form="unit-form" disabled={savingUnit} className={RE_BTN_PRIMARY}>
              {savingUnit ? 'Saving...' : editingUnit ? 'Save Unit' : 'Create Unit'}
            </button>
          </>
        }
      >
        <form id="unit-form" onSubmit={handleSaveUnit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className={RE_LABEL}>Project Name *</label>
              <input type="text" required value={unitForm.projectName} onChange={(e) => setUnitForm({ ...unitForm, projectName: e.target.value })} className={RE_INPUT} />
            </div>
            <div>
              <label className={RE_LABEL}>Unit No. *</label>
              <input type="text" required placeholder="A-2402" value={unitForm.unitNumber} onChange={(e) => setUnitForm({ ...unitForm, unitNumber: e.target.value })} className={RE_INPUT} />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className={RE_LABEL}>Tower</label>
              <input type="text" value={unitForm.tower} onChange={(e) => setUnitForm({ ...unitForm, tower: e.target.value })} className={RE_INPUT} />
            </div>
            <div>
              <label className={RE_LABEL}>Floor</label>
              <input type="number" min={0} value={unitForm.floor} onChange={(e) => setUnitForm({ ...unitForm, floor: Number(e.target.value) })} className={RE_INPUT} />
            </div>
            <div>
              <label className={RE_LABEL}>Config</label>
              <select value={unitForm.unitType} onChange={(e) => setUnitForm({ ...unitForm, unitType: e.target.value as RealEstateUnit['unitType'] })} className={RE_INPUT}>
                <option value="1BHK">1BHK</option>
                <option value="2BHK">2BHK</option>
                <option value="3BHK">3BHK</option>
                <option value="4BHK">4BHK</option>
                <option value="Penthouse">Penthouse</option>
                <option value="Office Suite">Office Suite</option>
                <option value="Retail Shop">Retail Shop</option>
              </select>
            </div>
            <div>
              <label className={RE_LABEL}>Facing</label>
              <select value={unitForm.facing} onChange={(e) => setUnitForm({ ...unitForm, facing: e.target.value as RealEstateUnit['facing'] })} className={RE_INPUT}>
                <option value="Sea View">Sea View</option>
                <option value="North">North</option>
                <option value="East">East</option>
                <option value="West">West</option>
                <option value="South">South</option>
                <option value="Park Facing">Park Facing</option>
                <option value="Burj Khalifa View">Burj Khalifa View</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className={RE_LABEL}>Carpet Sq.Ft</label>
              <input type="number" min={100} value={unitForm.carpetAreaSqFt} onChange={(e) => setUnitForm({ ...unitForm, carpetAreaSqFt: Number(e.target.value) })} className={RE_INPUT} />
            </div>
            <div>
              <label className={RE_LABEL}>Base Rate / SqFt</label>
              <input type="number" min={100} value={unitForm.baseRatePerSqFt} onChange={(e) => setUnitForm({ ...unitForm, baseRatePerSqFt: Number(e.target.value) })} className={RE_INPUT} />
            </div>
            <div>
              <label className={RE_LABEL}>Floor Rise / Fl</label>
              <input type="number" min={0} value={unitForm.floorRisePerSqFt} onChange={(e) => setUnitForm({ ...unitForm, floorRisePerSqFt: Number(e.target.value) })} className={RE_INPUT} />
            </div>
            <div>
              <label className={RE_LABEL}>Currency</label>
              <select value={unitForm.currency} onChange={(e) => setUnitForm({ ...unitForm, currency: e.target.value as 'INR' | 'AED' })} className={RE_INPUT}>
                <option value="INR">INR (₹)</option>
                <option value="AED">AED</option>
              </select>
            </div>
          </div>
        </form>
      </ReModal>

      {/* Bulk Floor Generator Modal */}
      <ReModal
        open={bulkModalOpen}
        onClose={() => setBulkModalOpen(false)}
        title="Bulk Tower Stacking Generator"
        subtitle="Generate sequential floor series (max 100 units per batch) with automated floor-rise pricing"
        footer={
          <>
            <button type="button" onClick={() => setBulkModalOpen(false)} className={RE_BTN_SECONDARY}>Cancel</button>
            <button type="submit" form="bulk-gen-form" disabled={generatingBulk} className={RE_BTN_PRIMARY}>
              <Layers className="w-3.5 h-3.5" />
              {generatingBulk ? 'Generating...' : 'Generate Tower Stack'}
            </button>
          </>
        }
      >
        <form id="bulk-gen-form" onSubmit={handleBulkGenerate} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className={RE_LABEL}>Project Name</label>
              <input type="text" required value={bulkForm.projectName} onChange={(e) => setBulkForm({ ...bulkForm, projectName: e.target.value })} className={RE_INPUT} />
            </div>
            <div>
              <label className={RE_LABEL}>Tower Name</label>
              <input type="text" required value={bulkForm.tower} onChange={(e) => setBulkForm({ ...bulkForm, tower: e.target.value })} className={RE_INPUT} />
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className={RE_LABEL}>Unit Prefix</label>
              <input type="text" value={bulkForm.prefix} onChange={(e) => setBulkForm({ ...bulkForm, prefix: e.target.value })} className={RE_INPUT} />
            </div>
            <div>
              <label className={RE_LABEL}>Start Floor</label>
              <input type="number" min={1} max={150} value={bulkForm.startFloor} onChange={(e) => setBulkForm({ ...bulkForm, startFloor: Number(e.target.value) })} className={RE_INPUT} />
            </div>
            <div>
              <label className={RE_LABEL}>End Floor</label>
              <input type="number" min={bulkForm.startFloor} max={150} value={bulkForm.endFloor} onChange={(e) => setBulkForm({ ...bulkForm, endFloor: Number(e.target.value) })} className={RE_INPUT} />
            </div>
            <div>
              <label className={RE_LABEL}>Units / Floor</label>
              <input type="number" min={1} max={8} value={bulkForm.unitsPerFloor} onChange={(e) => setBulkForm({ ...bulkForm, unitsPerFloor: Number(e.target.value) })} className={RE_INPUT} />
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className={RE_LABEL}>Config</label>
              <select value={bulkForm.unitType} onChange={(e) => setBulkForm({ ...bulkForm, unitType: e.target.value as RealEstateUnit['unitType'] })} className={RE_INPUT}>
                <option value="2BHK">2BHK</option>
                <option value="3BHK">3BHK</option>
                <option value="4BHK">4BHK</option>
                <option value="Penthouse">Penthouse</option>
              </select>
            </div>
            <div>
              <label className={RE_LABEL}>Carpet Sq.Ft</label>
              <input type="number" min={150} value={bulkForm.carpetAreaSqFt} onChange={(e) => setBulkForm({ ...bulkForm, carpetAreaSqFt: Number(e.target.value) })} className={RE_INPUT} />
            </div>
            <div>
              <label className={RE_LABEL}>Base Rate / SqFt</label>
              <input type="number" min={100} value={bulkForm.baseRatePerSqFt} onChange={(e) => setBulkForm({ ...bulkForm, baseRatePerSqFt: Number(e.target.value) })} className={RE_INPUT} />
            </div>
            <div>
              <label className={RE_LABEL}>Floor Rise / SqFt</label>
              <input type="number" min={0} value={bulkForm.floorRisePerSqFt} onChange={(e) => setBulkForm({ ...bulkForm, floorRisePerSqFt: Number(e.target.value) })} className={RE_INPUT} />
            </div>
          </div>
        </form>
      </ReModal>

      {/* Atomic Hold / Status Lock Modal */}
      <ReModal
        open={Boolean(statusUnit)}
        onClose={() => setStatusUnit(null)}
        title={`Unit Hold & Lock Control · ${statusUnit?.unitNumber}`}
        subtitle={`Current Status: ${statusUnit?.status}`}
        maxWidthClass="max-w-md"
        footer={
          <>
            <button type="button" onClick={() => setStatusUnit(null)} className={RE_BTN_SECONDARY}>Cancel</button>
            <button type="submit" form="unit-status-form" disabled={updatingStatus} className={RE_BTN_PRIMARY}>
              <CheckCircle2 className="w-3.5 h-3.5" />
              {updatingStatus ? 'Updating...' : 'Apply Status Lock'}
            </button>
          </>
        }
      >
        <form id="unit-status-form" onSubmit={handleStatusUpdate} className="space-y-3">
          <div>
            <label className={RE_LABEL}>Target Inventory Status</label>
            <select value={nextStatus} onChange={(e) => setNextStatus(e.target.value as UnitStatus)} className={RE_INPUT}>
              <option value="Available">Available (Release Hold)</option>
              <option value="Held">Held (Timed Atomic Hold Lock)</option>
              <option value="Reserved">Reserved (EOI Submitted)</option>
              <option value="Booked">Booked (Allotment Issued)</option>
              <option value="Sold">Sold (Agreement Executed)</option>
            </select>
          </div>
          {nextStatus !== 'Available' && (
            <>
              <div>
                <label className={RE_LABEL}>Buyer / Applicant Name</label>
                <input type="text" value={holdBuyerName} onChange={(e) => setHoldBuyerName(e.target.value)} className={RE_INPUT} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={RE_LABEL}>Sales RM</label>
                  <input type="text" value={holdAgentName} onChange={(e) => setHoldAgentName(e.target.value)} className={RE_INPUT} />
                </div>
                {nextStatus === 'Held' && (
                  <div>
                    <label className={RE_LABEL}>Hold Window (Mins)</label>
                    <input type="number" min={5} max={10080} value={holdMinutes} onChange={(e) => setHoldMinutes(Number(e.target.value))} className={RE_INPUT} />
                  </div>
                )}
              </div>
            </>
          )}
        </form>
      </ReModal>

      {/* Dynamic Micro-Listing Share Modal */}
      <ReModal
        open={Boolean(shareUnit)}
        onClose={() => setShareUnit(null)}
        title={`Share Micro-Listing · Unit ${shareUnit?.unitNumber}`}
        subtitle={shareUnit?.projectName}
        maxWidthClass="max-w-lg"
        footer={
          sharePreview && (
            <>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(sharePreview.publicUrl);
                    showToast('Copied public micro-listing URL.');
                  } catch {
                    showToast('Clipboard access unavailable.', 'info');
                  }
                }}
                className={RE_BTN_SECONDARY}
              >
                <Copy className="w-3.5 h-3.5" /> Copy URL
              </button>
              <a
                href={sharePreview.publicUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={RE_BTN_PRIMARY}
              >
                Open Live Micro-Listing <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </>
          )
        }
      >
        {sharePreview && (
          <div className="space-y-3">
            <div>
              <label className={RE_LABEL}>Public Interactive Brochure URL</label>
              <input type="text" readOnly value={sharePreview.publicUrl} className={RE_INPUT} />
            </div>
            <div>
              <label className={RE_LABEL}>Ready WhatsApp Pitch Message</label>
              <textarea rows={3} readOnly value={sharePreview.messageText} className={RE_INPUT} />
            </div>
          </div>
        )}
      </ReModal>

      {/* Statutory Cost Sheet Modal */}
      <ReModal
        open={Boolean(costUnit)}
        onClose={() => setCostUnit(null)}
        title={`Statutory Cost Sheet · Unit ${costUnit?.unitNumber}`}
        subtitle={costUnit ? `${costUnit.projectName} · ${costUnit.tower} · Floor ${costUnit.floor}` : undefined}
        maxWidthClass="max-w-2xl"
        footer={
          <>
            <button type="button" onClick={() => setCostUnit(null)} className={RE_BTN_SECONDARY}>Close</button>
            <button type="button" onClick={handlePrintCostSheet} disabled={!costSheet} className={RE_BTN_PRIMARY}>
              <Printer className="w-3.5 h-3.5" /> Print Cost Sheet
            </button>
          </>
        }
      >
        {costUnit && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-end gap-2 p-3 rounded-xl bg-slate-50 dark:bg-[#16161b] border border-slate-200/70 dark:border-white/[0.06]">
              <div className="flex-1">
                <label className={RE_LABEL}>Negotiated Launch Waiver / Discount ({costUnit.currency})</label>
                <input
                  type="number"
                  min={0}
                  value={discountInput}
                  onChange={(e) => setDiscountInput(Number(e.target.value))}
                  className={RE_INPUT}
                />
              </div>
              <button
                type="button"
                disabled={calcLoading}
                onClick={() => calculateUnitCostSheet(costUnit, discountInput)}
                className={RE_BTN_SECONDARY}
              >
                {calcLoading ? 'Calculating...' : 'Apply Waiver'}
              </button>
            </div>

            {costSheet && (
              <>
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#111216] border border-slate-200/70 dark:border-white/[0.06] space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-zinc-400">Basic Consideration ({costSheet.carpetAreaSqFt} SqFt)</span>
                    <span className="font-semibold text-slate-900 dark:text-white">{formatMoney(costSheet.basePrice, costSheet.currency)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-zinc-400">Floor Rise Premium (Fl {costUnit.floor})</span>
                    <span className="font-semibold text-slate-900 dark:text-white">{formatMoney(costSheet.floorRise, costSheet.currency)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-zinc-400">PLC &amp; Covered Car Parking</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {formatMoney(costSheet.plcCharge + costSheet.carParkingCost, costSheet.currency)}
                    </span>
                  </div>
                  {(costSheet.discountAmount || 0) > 0 && (
                    <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-semibold">
                      <span>Promotional Discount Waiver</span>
                      <span>-{formatMoney(costSheet.discountAmount || 0, costSheet.currency)}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-2 border-t border-slate-200/70 dark:border-white/[0.08] font-bold">
                    <span>Net Agreement Value</span>
                    <span>{formatMoney(costSheet.netAgreementValue, costSheet.currency)}</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#111216] border border-slate-200/70 dark:border-white/[0.06] space-y-1.5">
                  <p className="font-bold text-slate-700 dark:text-zinc-200 mb-1">Statutory Taxes &amp; Society Infrastructure</p>
                  {[...costSheet.statutoryCharges, ...costSheet.otherCharges].map((c, idx) => (
                    <div key={idx} className="flex justify-between text-slate-600 dark:text-zinc-300">
                      <span>{c.label}</span>
                      <span>{formatMoney(c.amount, costSheet.currency)}</span>
                    </div>
                  ))}
                  <div className="flex justify-between pt-2 border-t border-slate-200/70 dark:border-white/[0.08] text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                    <span>Grand Total (All-Inclusive)</span>
                    <span>{formatMoney(costSheet.grandTotal, costSheet.currency)}</span>
                  </div>
                </div>

                {costSheet.paymentSchedule && costSheet.paymentSchedule.length > 0 && (
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#111216] border border-slate-200/70 dark:border-white/[0.06] space-y-1.5">
                    <p className="font-bold text-slate-700 dark:text-zinc-200 mb-1">5-Stage Construction-Linked Plan</p>
                    {costSheet.paymentSchedule.map((st, idx) => (
                      <div key={idx} className="flex justify-between text-slate-600 dark:text-zinc-300">
                        <span>{st.milestone} ({st.percentage}%)</span>
                        <span className="font-semibold text-slate-900 dark:text-white">{formatMoney(st.amount, costSheet.currency)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </ReModal>

      <ReConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Inventory Unit"
        description={`Remove Unit ${deleteTarget?.unitNumber} (${deleteTarget?.projectName}) from inventory?`}
        confirmLabel="Delete Unit"
        destructive
        loading={deleting}
        onConfirm={handleDeleteUnit}
        onCancel={() => setDeleteTarget(null)}
      />

      <ReToastBanner toast={toast} onClose={clearToast} />
    </div>
  );
};
