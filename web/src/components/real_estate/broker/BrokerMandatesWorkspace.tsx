'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Calculator,
  CheckCircle2,
  Clock,
  FilePlus2,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Unlock
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import type { RealEstateMandate, RealEstateUnit } from '@/types/realEstate';
import { ReSelect } from '../shared/ReSelect';
import {
  ReConfirmDialog,
  ReEmptyState,
  ReModal,
  ReToastBanner,
  useReToast
} from '../shared/RealEstatePrimitives';
import {
  BrokerIconButton,
  BrokerTahoeToolbar,
  BrokerWorkspaceShell,
  CP_CONTENT_CARD,
  CP_CONTENT_SURFACE,
  CP_FIELD_CELL,
  CP_INPUT,
  CP_LABEL,
  CP_PRIMARY_BTN,
  CP_SECONDARY_BTN,
  CP_SUBTLE_PANEL,
} from './BrokerTahoePrimitives';
import { formatCompactMoney, formatMoney } from '../shared/realEstateUtils';

const UNIT_STATUS_STYLES: Record<string, string> = {
  Available: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
  Held: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25',
  Reserved: 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25',
  Booked: 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border-indigo-500/25',
  Sold: 'bg-slate-500/12 text-slate-600 dark:text-zinc-400 border-slate-500/25'
};

interface BrokerMandatesWorkspaceProps {
  onDealCreated?: () => void;
}

export const BrokerMandatesWorkspace: React.FC<BrokerMandatesWorkspaceProps> = ({
  onDealCreated
}) => {
  const { toast, showToast, clearToast } = useReToast();
  const [mandates, setMandates] = useState<RealEstateMandate[]>([]);
  const [selectedMandateId, setSelectedMandateId] = useState<string>('');
  const [units, setUnits] = useState<RealEstateUnit[]>([]);
  const [loadingMandates, setLoadingMandates] = useState(true);
  const [loadingUnits, setLoadingUnits] = useState(false);

  const [towerFilter, setTowerFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [ocOnly, setOcOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // React 19 purity-safe clock for hold countdown display
  const [nowTs, setNowTs] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setNowTs(Date.now()), 0);
    const interval = setInterval(() => setNowTs(Date.now()), 30000);
    return () => {
      clearTimeout(t);
      clearInterval(interval);
    };
  }, []);

  // Modals
  const [createMandateOpen, setCreateMandateOpen] = useState(false);
  const [savingMandate, setSavingMandate] = useState(false);
  const [mandateForm, setMandateForm] = useState({
    projectName: '',
    developerName: '',
    developerContactName: '',
    developerContactPhone: '',
    reraNumber: '',
    city: 'Mumbai',
    location: '',
    mandateType: 'Sole Selling' as RealEstateMandate['mandateType'],
    projectStatus: 'Under Construction' as 'Pre-Launch' | 'Under Construction' | 'Ready to Move',
    commissionSlabPct: '2.5',
    subBrokerDefaultSplitPct: '50',
    targetUnits: '24',
    notes: ''
  });

  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkSaving, setBulkSaving] = useState(false);
  const [bulkForm, setBulkForm] = useState({
    tower: 'Tower A',
    startFloor: '1',
    endFloor: '5',
    unitsPerFloor: '4',
    unitType: '3BHK',
    carpetAreaSqFt: '1320',
    baseRatePerSqFt: '19500',
    floorRisePerSqFt: '120',
    plcCharge: '350000',
    carParkingCost: '600000',
    isOcReceived: false
  });

  const [addUnitOpen, setAddUnitOpen] = useState(false);
  const [unitSaving, setUnitSaving] = useState(false);
  const [unitForm, setUnitForm] = useState({
    unitNumber: '',
    tower: 'Tower A',
    floor: '10',
    unitType: '3BHK',
    carpetAreaSqFt: '1280',
    baseRatePerSqFt: '19500',
    plcCharge: '250000',
    carParkingCost: '500000',
    isOcReceived: false
  });

  // Selected Unit Drawer + Hold + Deal Conversion
  const [activeUnit, setActiveUnit] = useState<RealEstateUnit | null>(null);
  const [holdBuyerName, setHoldBuyerName] = useState('');
  const [holdAgentName, setHoldAgentName] = useState('Rohan Deshmukh');
  const [holdBusy, setHoldBusy] = useState(false);

  const [deleteMandateConfirm, setDeleteMandateConfirm] = useState<{
    mandate: RealEstateMandate;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [deletingMandate, setDeletingMandate] = useState(false);

  const fetchMandates = useCallback(async (preferredId?: string) => {
    try {
      setLoadingMandates(true);
      const res = await apiClient<{ success: boolean; mandates: RealEstateMandate[] }>(
        '/api/real-estate/cp/mandates'
      );
      const list = res?.mandates || [];
      setMandates(list);
      setSelectedMandateId((prev) => {
        if (preferredId && list.some((m) => m._id === preferredId)) return preferredId;
        if (prev && list.some((m) => m._id === prev)) return prev;
        return list[0]?._id || '';
      });
    } catch {
      showToast('Failed to load mandated projects.', 'error');
    } finally {
      setLoadingMandates(false);
    }
  }, [showToast]);

  const fetchUnits = useCallback(async (mandateId: string) => {
    if (!mandateId) {
      setUnits([]);
      return;
    }
    try {
      setLoadingUnits(true);
      const res = await apiClient<{ success: boolean; units: RealEstateUnit[] }>(
        `/api/real-estate/cp/mandates/${mandateId}/units`
      );
      setUnits(res?.units || []);
    } catch {
      showToast('Failed to load stacking plan units.', 'error');
    } finally {
      setLoadingUnits(false);
    }
  }, [showToast]);

  useEffect(() => {
    void Promise.resolve().then(() => fetchMandates());
  }, [fetchMandates]);

  useEffect(() => {
    const handleSync = () => {
      void fetchMandates(selectedMandateId || undefined);
      if (selectedMandateId) void fetchUnits(selectedMandateId);
    };
    window.addEventListener('tharo:broker_data_updated', handleSync);
    return () => window.removeEventListener('tharo:broker_data_updated', handleSync);
  }, [fetchMandates, fetchUnits, selectedMandateId]);

  useEffect(() => {
    if (selectedMandateId) {
      void Promise.resolve().then(() => fetchUnits(selectedMandateId));
    } else {
      void Promise.resolve().then(() => setUnits([]));
    }
  }, [selectedMandateId, fetchUnits]);

  const selectedMandate = useMemo(
    () => mandates.find((m) => m._id === selectedMandateId) || null,
    [mandates, selectedMandateId]
  );

  const towers = useMemo(() => {
    const set = new Set(units.map((u) => u.tower).filter(Boolean));
    return ['all', ...Array.from(set)];
  }, [units]);

  const filteredUnits = useMemo(() => {
    return units.filter((u) => {
      if (towerFilter !== 'all' && u.tower !== towerFilter) return false;
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (ocOnly && !u.isOcReceived) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hit =
          u.unitNumber.toLowerCase().includes(q) ||
          u.unitType.toLowerCase().includes(q) ||
          u.tower.toLowerCase().includes(q) ||
          (u.heldByBuyerName || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [units, towerFilter, statusFilter, ocOnly, searchQuery]);

  const unitsByFloor = useMemo(() => {
    const map = new Map<number, RealEstateUnit[]>();
    for (const u of filteredUnits) {
      const f = Number(u.floor || 0);
      const bucket = map.get(f) || [];
      bucket.push(u);
      map.set(f, bucket);
    }
    return Array.from(map.entries()).sort((a, b) => b[0] - a[0]);
  }, [filteredUnits]);

  const handleCreateMandate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mandateForm.projectName.trim() || !mandateForm.developerName.trim()) {
      showToast('Project name and developer client name are required.', 'error');
      return;
    }
    try {
      setSavingMandate(true);
      const res = await apiClient<{ success: boolean; mandate: RealEstateMandate }>(
        '/api/real-estate/cp/mandates',
        {
          method: 'POST',
          body: JSON.stringify({
            ...mandateForm,
            commissionSlabPct: Number(mandateForm.commissionSlabPct || 2.5),
            subBrokerDefaultSplitPct: Number(mandateForm.subBrokerDefaultSplitPct || 50),
            targetUnits: Number(mandateForm.targetUnits || 24)
          })
        }
      );
      showToast(`Mandate created for ${res.mandate.projectName}.`);
      setCreateMandateOpen(false);
      setMandateForm({
        projectName: '',
        developerName: '',
        developerContactName: '',
        developerContactPhone: '',
        reraNumber: '',
        city: 'Mumbai',
        location: '',
        mandateType: 'Sole Selling',
        projectStatus: 'Under Construction',
        commissionSlabPct: '2.5',
        subBrokerDefaultSplitPct: '50',
        targetUnits: '24',
        notes: ''
      });
      await fetchMandates(res.mandate._id);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to create mandate.', 'error');
    } finally {
      setSavingMandate(false);
    }
  };

  const handleBulkGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMandateId) return;
    try {
      setBulkSaving(true);
      const res = await apiClient<{ success: boolean; count: number }>(
        `/api/real-estate/cp/mandates/${selectedMandateId}/units/bulk-generate`,
        {
          method: 'POST',
          body: JSON.stringify({
            ...bulkForm,
            startFloor: Number(bulkForm.startFloor),
            endFloor: Number(bulkForm.endFloor),
            unitsPerFloor: Number(bulkForm.unitsPerFloor),
            carpetAreaSqFt: Number(bulkForm.carpetAreaSqFt),
            baseRatePerSqFt: Number(bulkForm.baseRatePerSqFt),
            floorRisePerSqFt: Number(bulkForm.floorRisePerSqFt),
            plcCharge: Number(bulkForm.plcCharge),
            carParkingCost: Number(bulkForm.carParkingCost)
          })
        }
      );
      showToast(`Generated ${res.count} units in stacking plan.`);
      setBulkModalOpen(false);
      await Promise.all([fetchUnits(selectedMandateId), fetchMandates(selectedMandateId)]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Bulk generation failed.', 'error');
    } finally {
      setBulkSaving(false);
    }
  };

  const handleAddSingleUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMandateId || !unitForm.unitNumber.trim()) {
      showToast('Unit number is required.', 'error');
      return;
    }
    try {
      setUnitSaving(true);
      await apiClient(`/api/real-estate/cp/mandates/${selectedMandateId}/units`, {
        method: 'POST',
        body: JSON.stringify({
          ...unitForm,
          floor: Number(unitForm.floor),
          carpetAreaSqFt: Number(unitForm.carpetAreaSqFt),
          baseRatePerSqFt: Number(unitForm.baseRatePerSqFt),
          plcCharge: Number(unitForm.plcCharge),
          carParkingCost: Number(unitForm.carParkingCost)
        })
      });
      showToast(`Added unit ${unitForm.unitNumber}.`);
      setAddUnitOpen(false);
      setUnitForm({
        unitNumber: '',
        tower: 'Tower A',
        floor: '10',
        unitType: '3BHK',
        carpetAreaSqFt: '1280',
        baseRatePerSqFt: '19500',
        plcCharge: '250000',
        carParkingCost: '500000',
        isOcReceived: false
      });
      await Promise.all([fetchUnits(selectedMandateId), fetchMandates(selectedMandateId)]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not add unit.', 'error');
    } finally {
      setUnitSaving(false);
    }
  };

  const handleTransitionUnit = async (
    unit: RealEstateUnit,
    nextStatus: 'Available' | 'Held' | 'Reserved' | 'Booked'
  ) => {
    try {
      setHoldBusy(true);
      const res = await apiClient<{ success: boolean; unit: RealEstateUnit }>(
        `/api/real-estate/cp/units/${unit._id}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: nextStatus,
            buyerName: holdBuyerName || unit.heldByBuyerName || 'Walk-In Buyer',
            agentName: holdAgentName || 'Channel Partner Desk',
            holdDurationMinutes: 60
          })
        }
      );
      setActiveUnit(res.unit);
      showToast(
        nextStatus === 'Held'
          ? `60-minute soft-hold locked on ${unit.unitNumber}.`
          : `Unit ${unit.unitNumber} updated to ${nextStatus}.`
      );
      await Promise.all([fetchUnits(selectedMandateId), fetchMandates(selectedMandateId)]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update unit status.', 'error');
    } finally {
      setHoldBusy(false);
    }
  };

  const handleCreateDealFromUnit = async (unit: RealEstateUnit) => {
    if (!selectedMandate) return;
    const buyer = (holdBuyerName || unit.heldByBuyerName || '').trim();
    if (!buyer) {
      showToast('Enter buyer name before converting unit to a deal.', 'error');
      return;
    }
    try {
      setHoldBusy(true);
      const slab = selectedMandate.commissionSlabPct || 2.5;
      await apiClient('/api/real-estate/deals', {
        method: 'POST',
        body: JSON.stringify({
          vertical: 'broker_os',
          mandateId: selectedMandate._id,
          projectId: selectedMandate.projectId,
          projectName: selectedMandate.projectName,
          unitId: unit._id,
          unitNumber: unit.unitNumber,
          clientName: buyer,
          clientPhone: '+919820000001',
          agentName: holdAgentName || 'Rohan Deshmukh',
          propertyOrUnitTitle: `${selectedMandate.projectName} · Unit ${unit.unitNumber}`,
          dealType: 'Off-Plan Booking',
          dealCategory: 'Primary Developer',
          dealValue: unit.totalAgreementValue,
          commissionPercentage: slab,
          grossCommission: Math.round(unit.totalAgreementValue * (slab / 100)),
          currency: 'INR',
          stage: 'Token Received',
          country: 'IN',
          expectedCloseDate: new Date(Date.now() + 30 * 86400000).toISOString()
        })
      });
      showToast(`Deal created for ${buyer} on Unit ${unit.unitNumber}.`);
      setActiveUnit(null);
      onDealCreated?.();
      await Promise.all([fetchUnits(selectedMandateId), fetchMandates(selectedMandateId)]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create deal from unit.', 'error');
    } finally {
      setHoldBusy(false);
    }
  };

  const handleDeleteMandate = async () => {
    if (!deleteMandateConfirm) return;
    try {
      setDeletingMandate(true);
      await apiClient(`/api/real-estate/cp/mandates/${deleteMandateConfirm.mandate._id}`, {
        method: 'DELETE'
      });
      showToast(`Removed mandate ${deleteMandateConfirm.mandate.projectName}.`);
      setDeleteMandateConfirm(null);
      await fetchMandates();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete mandate.', 'error');
    } finally {
      setDeletingMandate(false);
    }
  };

  const costBreakdown = useMemo(() => {
    if (!activeUnit) return null;
    const base = Math.round(
      (activeUnit.superBuiltUpSqFt || activeUnit.carpetAreaSqFt || 1000) *
        (activeUnit.baseRatePerSqFt || 18000)
    );
    const floorRise = Math.round(
      (activeUnit.superBuiltUpSqFt || activeUnit.carpetAreaSqFt || 1000) *
        ((activeUnit.floor || 1) * (activeUnit.floorRisePerSqFt || 0))
    );
    const agreement = activeUnit.totalAgreementValue || base + floorRise + (activeUnit.plcCharge || 0) + (activeUnit.carParkingCost || 0);
    const stampDuty = Math.round(agreement * 0.06);
    const gst = activeUnit.isOcReceived ? 0 : Math.round(agreement * 0.05);
    const registration = 30000;
    const allIn = agreement + stampDuty + gst + registration;
    return { base, floorRise, agreement, stampDuty, gst, registration, allIn };
  }, [activeUnit]);

  return (
    <BrokerWorkspaceShell>
      <ReToastBanner toast={toast} onClose={clearToast} />

      <BrokerTahoeToolbar
        title="Mandated Projects & Live Stacking Plan"
        trailing={
          <div className="flex items-center gap-2">
            {selectedMandate && (
              <>
                <button
                  type="button"
                  onClick={() => setAddUnitOpen(true)}
                  className={CP_SECONDARY_BTN}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Unit</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBulkModalOpen(true)}
                  className={CP_SECONDARY_BTN}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Bulk Generate</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setCreateMandateOpen(true)}
              className={CP_PRIMARY_BTN}
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>New Mandate</span>
            </button>
          </div>
        }
      />

      {/* Mandate Selector Cards */}
      {loadingMandates ? (
        <div className={`${CP_CONTENT_SURFACE} p-6 text-xs text-slate-600 dark:text-zinc-400`}>
          Loading active mandates...
        </div>
      ) : mandates.length === 0 ? (
        <ReEmptyState
          icon={<Building2 className="w-5 h-5" />}
          title="No project mandates configured yet"
          description="Add your first sole-selling, post-OC, or managed leasing mandate to unlock live tower stacking and 60-minute soft-holds."
          action={
            <button type="button" onClick={() => setCreateMandateOpen(true)} className={CP_PRIMARY_BTN}>
              Create First Mandate
            </button>
          }
        />
      ) : (
        <>
          <div className="pt-1 px-0.5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {mandates.map((m) => {
              const isSelected = m._id === selectedMandateId;
              const stats = m.unitStats || { total: 0, available: 0, held: 0, booked: 0, ocReady: 0 };
              const progressPct =
                m.targetUnits > 0 ? Math.min(100, Math.round((stats.booked / m.targetUnits) * 100)) : 0;

              return (
                <div
                  key={m._id}
                  onClick={() => setSelectedMandateId(m._id)}
                  className={`${CP_CONTENT_CARD} p-4 cursor-pointer transition-all hover:-translate-y-[1px] ${
                    isSelected
                      ? 'border-amber-500/75 ring-1 ring-amber-500/25 shadow-xs'
                      : 'hover:border-slate-300 dark:hover:border-white/20'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11.5px] font-medium text-amber-600 dark:text-amber-400 truncate">
                        {m.mandateCode} · {m.mandateType}
                      </div>
                      <h4 className="text-sm font-semibold text-slate-900 dark:text-zinc-100 truncate mt-0.5">
                        {m.projectName}
                      </h4>
                      <p className="text-[11.5px] text-slate-600 dark:text-zinc-400 truncate">
                        {m.developerName}
                      </p>
                    </div>
                    <BrokerIconButton
                      label={`Remove mandate ${m.projectName}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteMandateConfirm({ mandate: m, anchorEl: e.currentTarget });
                      }}
                      className="text-slate-500 hover:text-rose-600 dark:text-zinc-400 dark:hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </BrokerIconButton>
                  </div>

                  <div className="mt-3 grid grid-cols-4 gap-2 text-[11.5px] tabular-nums">
                    <div>
                      <span className="text-slate-600 dark:text-zinc-400 block">Slab</span>
                      <span className="font-semibold text-slate-900 dark:text-zinc-100">
                        {m.commissionSlabPct}%
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-600 dark:text-zinc-400 block">Available</span>
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                        {stats.available}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-600 dark:text-zinc-400 block">Held</span>
                      <span className="font-semibold text-amber-600 dark:text-amber-400">
                        {stats.held}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-600 dark:text-zinc-400 block">Booked</span>
                      <span className="font-semibold text-slate-900 dark:text-zinc-100">
                        {stats.booked}/{m.targetUnits}
                      </span>
                    </div>
                  </div>

                  <div className="mt-2.5 h-1.5 w-full rounded-sm bg-slate-100 dark:bg-white/[0.06] overflow-hidden">
                    <div
                      className="h-full bg-amber-500 transition-all"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Selected Mandate Stacking Filters */}
          {selectedMandate && (
            <div className={`${CP_CONTENT_SURFACE} p-4 space-y-4`}>
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-56">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Unit, config or buyer..."
                      className={`${CP_INPUT} pl-8 pr-3`}
                    />
                  </div>

                  <ReSelect
                    value={towerFilter}
                    onChange={setTowerFilter}
                    options={towers.map((t) => ({
                      value: t,
                      label: t === 'all' ? 'All Towers' : t
                    }))}
                    className="w-36"
                  />

                  <ReSelect
                    value={statusFilter}
                    onChange={setStatusFilter}
                    options={[
                      { value: 'all', label: 'All Statuses' },
                      { value: 'Available', label: 'Available' },
                      { value: 'Held', label: 'Held (60m)' },
                      { value: 'Reserved', label: 'Reserved' },
                      { value: 'Booked', label: 'Booked' }
                    ]}
                    className="w-36"
                  />

                  <button
                    type="button"
                    onClick={() => setOcOnly((v) => !v)}
                    className={`h-8 px-3 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                      ocOnly
                        ? 'bg-emerald-500/12 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                        : 'bg-white dark:bg-[#18181d] border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-300'
                    }`}
                  >
                    OC Ready Only
                  </button>
                </div>

                <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-zinc-400">
                  <span className="tabular-nums">{filteredUnits.length} units shown</span>
                  <BrokerIconButton
                    label="Refresh stacking plan"
                    onClick={() => void fetchUnits(selectedMandateId)}
                    disabled={loadingUnits}
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingUnits ? 'animate-spin' : ''}`} />
                  </BrokerIconButton>
                </div>
              </div>

              {/* Tower Stacking Grid */}
              {loadingUnits ? (
                <div className="py-10 text-center text-xs text-slate-600 dark:text-zinc-400">
                  Loading tower floors...
                </div>
              ) : unitsByFloor.length === 0 ? (
                <ReEmptyState
                  icon={<Layers className="w-5 h-5" />}
                  title="No units match this filter"
                  description="Bulk generate floors or adjust your tower and status filters."
                />
              ) : (
                <div className="space-y-3">
                  {unitsByFloor.map(([floorNum, floorUnits]) => (
                    <div
                      key={floorNum}
                      className="flex flex-col sm:flex-row sm:items-stretch gap-2.5 pb-2.5 border-b border-slate-100 dark:border-white/[0.06] last:border-b-0"
                    >
                      <div className="w-20 shrink-0 flex items-center text-xs font-semibold text-slate-600 dark:text-zinc-400 tabular-nums">
                        Floor {floorNum}
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2 flex-1">
                        {floorUnits.map((unit) => {
                          const holdMinsLeft =
                            unit.status === 'Held' && unit.holdExpiresAt && nowTs > 0
                              ? Math.max(0, Math.ceil((new Date(unit.holdExpiresAt).getTime() - nowTs) / 60000))
                              : null;

                          return (
                            <button
                              key={unit._id}
                              type="button"
                              onClick={() => {
                                setActiveUnit(unit);
                                setHoldBuyerName(unit.heldByBuyerName || '');
                              }}
                              className={`text-left p-2.5 rounded-xl border transition-colors hover:border-amber-500/60 cursor-pointer ${
                                UNIT_STATUS_STYLES[unit.status] || UNIT_STATUS_STYLES.Available
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-xs font-semibold tabular-nums">{unit.unitNumber}</span>
                                <span className="text-[11.5px] font-medium">{unit.unitType}</span>
                              </div>
                              <div className="mt-1 text-xs font-bold tabular-nums">
                                {formatCompactMoney(unit.totalAgreementValue, unit.currency)}
                              </div>
                              <div className="mt-0.5 flex items-center justify-between text-[11.5px] opacity-90">
                                <span>{unit.carpetAreaSqFt} sq.ft</span>
                                {unit.isOcReceived ? <span>OC</span> : null}
                              </div>
                              {holdMinsLeft !== null && (
                                <div className="mt-1 flex items-center gap-1 text-[11.5px] font-semibold">
                                  <Clock className="w-3 h-3" />
                                  {holdMinsLeft}m hold
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Create Mandate Modal */}
      <ReModal
        open={createMandateOpen}
        onClose={() => setCreateMandateOpen(false)}
        title="New Mandated Developer Project"
        subtitle="Runs independently inside Channel Partner OS with dedicated stacking and cost sheets"
        footer={
          <>
            <button type="button" onClick={() => setCreateMandateOpen(false)} className={CP_SECONDARY_BTN}>
              Cancel
            </button>
            <button
              type="submit"
              form="cp-create-mandate-form"
              disabled={savingMandate}
              className={CP_PRIMARY_BTN}
            >
              {savingMandate ? 'Creating...' : 'Create Mandate'}
            </button>
          </>
        }
      >
        <form id="cp-create-mandate-form" onSubmit={handleCreateMandate} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Project Name</label>
              <input
                type="text"
                required
                value={mandateForm.projectName}
                onChange={(e) => setMandateForm((p) => ({ ...p, projectName: e.target.value }))}
                placeholder="e.g. Emerald Bay Residences"
                className={CP_INPUT}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Developer / Client Name</label>
              <input
                type="text"
                required
                value={mandateForm.developerName}
                onChange={(e) => setMandateForm((p) => ({ ...p, developerName: e.target.value }))}
                placeholder="e.g. Keystone Infra LLP"
                className={CP_INPUT}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Mandate Scope</label>
              <ReSelect
                value={mandateForm.mandateType}
                onChange={(val) =>
                  setMandateForm((p) => ({
                    ...p,
                    mandateType: val as RealEstateMandate['mandateType']
                  }))
                }
                options={[
                  { value: 'Sole Selling', label: 'Sole Selling' },
                  { value: 'Exclusive Post-OC', label: 'Exclusive Post-OC' },
                  { value: 'Co-Mandate', label: 'Co-Mandate' },
                  { value: 'Managed Leasing Desk', label: 'Managed Leasing Desk' }
                ]}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Commission Slab (%)</label>
              <input
                type="number"
                step="0.25"
                value={mandateForm.commissionSlabPct}
                onChange={(e) => setMandateForm((p) => ({ ...p, commissionSlabPct: e.target.value }))}
                className={CP_INPUT}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Target Units</label>
              <input
                type="number"
                value={mandateForm.targetUnits}
                onChange={(e) => setMandateForm((p) => ({ ...p, targetUnits: e.target.value }))}
                className={CP_INPUT}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>City</label>
              <input
                type="text"
                value={mandateForm.city}
                onChange={(e) => setMandateForm((p) => ({ ...p, city: e.target.value }))}
                className={CP_INPUT}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Micro-Market / Location</label>
              <input
                type="text"
                value={mandateForm.location}
                onChange={(e) => setMandateForm((p) => ({ ...p, location: e.target.value }))}
                placeholder="Worli / Indiranagar"
                className={CP_INPUT}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>RERA Number</label>
              <input
                type="text"
                value={mandateForm.reraNumber}
                onChange={(e) => setMandateForm((p) => ({ ...p, reraNumber: e.target.value }))}
                placeholder="MH-RERA-P518..."
                className={CP_INPUT}
              />
            </div>
          </div>
        </form>
      </ReModal>

      {/* Bulk Generate Units Modal */}
      <ReModal
        open={bulkModalOpen}
        onClose={() => setBulkModalOpen(false)}
        title={`Bulk Generate Units${selectedMandate ? ` · ${selectedMandate.projectName}` : ''}`}
        footer={
          <>
            <button type="button" onClick={() => setBulkModalOpen(false)} className={CP_SECONDARY_BTN}>
              Cancel
            </button>
            <button type="submit" form="cp-bulk-units-form" disabled={bulkSaving} className={CP_PRIMARY_BTN}>
              {bulkSaving ? 'Generating...' : 'Generate Tower Grid'}
            </button>
          </>
        }
      >
        <form id="cp-bulk-units-form" onSubmit={handleBulkGenerate} className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Tower</label>
              <input
                type="text"
                value={bulkForm.tower}
                onChange={(e) => setBulkForm((p) => ({ ...p, tower: e.target.value }))}
                className={CP_INPUT}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Start Floor</label>
              <input
                type="number"
                value={bulkForm.startFloor}
                onChange={(e) => setBulkForm((p) => ({ ...p, startFloor: e.target.value }))}
                className={CP_INPUT}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>End Floor</label>
              <input
                type="number"
                value={bulkForm.endFloor}
                onChange={(e) => setBulkForm((p) => ({ ...p, endFloor: e.target.value }))}
                className={CP_INPUT}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Units / Floor</label>
              <input
                type="number"
                value={bulkForm.unitsPerFloor}
                onChange={(e) => setBulkForm((p) => ({ ...p, unitsPerFloor: e.target.value }))}
                className={CP_INPUT}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Unit Type</label>
              <ReSelect
                value={bulkForm.unitType}
                onChange={(val) => setBulkForm((p) => ({ ...p, unitType: val }))}
                options={[
                  { value: '1BHK', label: '1BHK' },
                  { value: '2BHK', label: '2BHK' },
                  { value: '3BHK', label: '3BHK' },
                  { value: '4BHK', label: '4BHK' },
                  { value: 'Penthouse', label: 'Penthouse' },
                  { value: 'Office Suite', label: 'Office Suite' }
                ]}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Carpet Area (sq.ft)</label>
              <input
                type="number"
                value={bulkForm.carpetAreaSqFt}
                onChange={(e) => setBulkForm((p) => ({ ...p, carpetAreaSqFt: e.target.value }))}
                className={CP_INPUT}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Base Rate / sq.ft</label>
              <input
                type="number"
                value={bulkForm.baseRatePerSqFt}
                onChange={(e) => setBulkForm((p) => ({ ...p, baseRatePerSqFt: e.target.value }))}
                className={CP_INPUT}
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={bulkForm.isOcReceived}
              onChange={(e) => setBulkForm((p) => ({ ...p, isOcReceived: e.target.checked }))}
              className="rounded border-slate-300"
            />
            OC Received (0% GST ready-to-move inventory)
          </label>
        </form>
      </ReModal>

      {/* Add Single Unit Modal */}
      <ReModal
        open={addUnitOpen}
        onClose={() => setAddUnitOpen(false)}
        title="Add Mandate Unit"
        footer={
          <>
            <button type="button" onClick={() => setAddUnitOpen(false)} className={CP_SECONDARY_BTN}>
              Cancel
            </button>
            <button type="submit" form="cp-single-unit-form" disabled={unitSaving} className={CP_PRIMARY_BTN}>
              {unitSaving ? 'Adding...' : 'Save Unit'}
            </button>
          </>
        }
      >
        <form id="cp-single-unit-form" onSubmit={handleAddSingleUnit} className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Unit Number</label>
              <input
                type="text"
                required
                value={unitForm.unitNumber}
                onChange={(e) => setUnitForm((p) => ({ ...p, unitNumber: e.target.value }))}
                placeholder="A-1004"
                className={CP_INPUT}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Tower</label>
              <input
                type="text"
                value={unitForm.tower}
                onChange={(e) => setUnitForm((p) => ({ ...p, tower: e.target.value }))}
                className={CP_INPUT}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Floor</label>
              <input
                type="number"
                value={unitForm.floor}
                onChange={(e) => setUnitForm((p) => ({ ...p, floor: e.target.value }))}
                className={CP_INPUT}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Config</label>
              <ReSelect
                value={unitForm.unitType}
                onChange={(val) => setUnitForm((p) => ({ ...p, unitType: val }))}
                options={[
                  { value: '2BHK', label: '2BHK' },
                  { value: '3BHK', label: '3BHK' },
                  { value: '4BHK', label: '4BHK' },
                  { value: 'Penthouse', label: 'Penthouse' }
                ]}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Carpet (sq.ft)</label>
              <input
                type="number"
                value={unitForm.carpetAreaSqFt}
                onChange={(e) => setUnitForm((p) => ({ ...p, carpetAreaSqFt: e.target.value }))}
                className={CP_INPUT}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Rate / sq.ft</label>
              <input
                type="number"
                value={unitForm.baseRatePerSqFt}
                onChange={(e) => setUnitForm((p) => ({ ...p, baseRatePerSqFt: e.target.value }))}
                className={CP_INPUT}
              />
            </div>
          </div>
        </form>
      </ReModal>

      {/* Unit Cost Sheet, 60-Min Hold & Convert to Deal Modal */}
      <ReModal
        open={Boolean(activeUnit)}
        onClose={() => setActiveUnit(null)}
        title={activeUnit ? `${activeUnit.projectName} · Unit ${activeUnit.unitNumber}` : 'Unit Details'}
        subtitle={
          activeUnit
            ? `${activeUnit.tower} · Floor ${activeUnit.floor} · ${activeUnit.unitType} · ${activeUnit.carpetAreaSqFt} sq.ft`
            : undefined
        }
        maxWidthClass="max-w-xl"
      >
        {activeUnit && costBreakdown && (
          <div className="space-y-4 text-xs">
            <div className={`${CP_SUBTLE_PANEL} flex items-center justify-between p-3`}>
              <div className="flex items-center gap-2">
                <Calculator className="w-4 h-4 text-amber-500" />
                <span className="font-semibold text-slate-900 dark:text-zinc-100">
                  All-In Buyer Cost Sheet
                </span>
              </div>
              <span className="font-bold text-sm text-amber-600 dark:text-amber-400 tabular-nums">
                {formatMoney(costBreakdown.allIn, 'INR')}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 p-3 rounded-xl border border-slate-200/70 dark:border-white/[0.08] tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-zinc-400">Agreement Value</span>
                <span className="font-semibold text-slate-900 dark:text-zinc-100">{formatMoney(costBreakdown.agreement, 'INR')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-zinc-400">Stamp Duty (6%)</span>
                <span className="font-semibold text-slate-900 dark:text-zinc-100">{formatMoney(costBreakdown.stampDuty, 'INR')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-zinc-400">
                  GST ({activeUnit.isOcReceived ? '0% OC Exempt' : '5%'})
                </span>
                <span className="font-semibold text-slate-900 dark:text-zinc-100">{formatMoney(costBreakdown.gst, 'INR')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-zinc-400">Registration Fee</span>
                <span className="font-semibold text-slate-900 dark:text-zinc-100">{formatMoney(costBreakdown.registration, 'INR')}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Prospect / Buyer Name</label>
                <input
                  type="text"
                  value={holdBuyerName}
                  onChange={(e) => setHoldBuyerName(e.target.value)}
                  placeholder="Buyer full name"
                  className={CP_INPUT}
                />
              </div>
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Partner Advisor</label>
                <input
                  type="text"
                  value={holdAgentName}
                  onChange={(e) => setHoldAgentName(e.target.value)}
                  className={CP_INPUT}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2">
              {activeUnit.status === 'Available' && (
                <button
                  type="button"
                  disabled={holdBusy}
                  onClick={() => void handleTransitionUnit(activeUnit, 'Held')}
                  className={CP_SECONDARY_BTN}
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Place 60-Min Hold</span>
                </button>
              )}
              {activeUnit.status !== 'Available' && activeUnit.status !== 'Sold' && (
                <button
                  type="button"
                  disabled={holdBusy}
                  onClick={() => void handleTransitionUnit(activeUnit, 'Available')}
                  className={CP_SECONDARY_BTN}
                >
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Release to Available</span>
                </button>
              )}
              {activeUnit.status !== 'Booked' && activeUnit.status !== 'Sold' && (
                <button
                  type="button"
                  disabled={holdBusy}
                  onClick={() => void handleTransitionUnit(activeUnit, 'Booked')}
                  className={CP_SECONDARY_BTN}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Mark Booked</span>
                </button>
              )}
              <button
                type="button"
                disabled={holdBusy}
                onClick={() => void handleCreateDealFromUnit(activeUnit)}
                className={CP_PRIMARY_BTN}
              >
                Create Booking Deal
              </button>
            </div>
          </div>
        )}
      </ReModal>

      <ReConfirmDialog
        open={Boolean(deleteMandateConfirm)}
        title="Remove Mandate Project"
        description={
          deleteMandateConfirm
            ? `Remove ${deleteMandateConfirm.mandate.projectName} and its stacking units from Channel Partner OS?`
            : ''
        }
        confirmLabel="Remove Mandate"
        destructive
        loading={deletingMandate}
        anchorEl={deleteMandateConfirm?.anchorEl || null}
        onConfirm={() => void handleDeleteMandate()}
        onCancel={() => setDeleteMandateConfirm(null)}
      />
    </BrokerWorkspaceShell>
  );
};
