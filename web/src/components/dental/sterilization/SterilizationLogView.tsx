'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import { useBranch } from '@/context/BranchContext';
import { apiClient } from '@/lib/api';
import {
  ShieldCheck,
  Plus,
  Search,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Clock,
  Trash2,
  X,
  Printer,
  Download,
  AlertCircle,
  Thermometer,
  Gauge,
  FlaskConical
} from 'lucide-react';

export interface SterilizationCycleRecord {
  _id: string;
  branchId?: string;
  cycleNumber: string;
  autoclaveUnit: string;
  cassetteIds: string[];
  temperatureCelsius: number;
  pressurePsi: number;
  durationMinutes: number;
  chemicalIndicatorResult: 'pass' | 'fail';
  sporeTestResult: 'pass' | 'fail' | 'pending';
  operatorName: string;
  notes?: string;
  signedOffAt?: string;
  loggedAt?: string;
  createdAt?: string;
}

export interface SterilizationBranchOption {
  id?: string;
  branchId?: string;
  _id?: string;
  name?: string;
}

interface SterilizationLogViewProps {
  branchId?: string;
  branches?: SterilizationBranchOption[];
}

const PRESET_CASSETTES = [
  'RCT Endo Set',
  'Surgical Extraction Tray',
  'Implant Surgery Kit',
  'Prosthodontic Crown Tray',
  'Scaling Handpieces'
];

const SHEET_SPRING = { type: 'spring' as const, stiffness: 420, damping: 34, mass: 0.85 };

function formatResultLabel(val: string): string {
  if (val === 'pass') return 'Pass';
  if (val === 'fail') return 'Fail';
  return 'Pending';
}

export const SterilizationLogView: React.FC<SterilizationLogViewProps> = ({
  branchId: propBranchId,
  branches: propBranches
}) => {
  const { selectedBranchId, branches: contextBranches, staff } = useBranch();
  const activeBranchId = propBranchId || selectedBranchId || 'branch_calicut';
  const availableBranches = (propBranches && propBranches.length > 0 ? propBranches : contextBranches) || [];

  const activeBranchName =
    availableBranches.find(
      (b: SterilizationBranchOption) =>
        b?.id === activeBranchId || b?.branchId === activeBranchId || b?._id === activeBranchId
    )?.name || (activeBranchId === 'all' ? 'All Branches' : activeBranchId);

  const [cycles, setCycles] = useState<SterilizationCycleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [sporeFilter, setSporeFilter] = useState<'all' | 'pending' | 'pass' | 'fail'>('all');

  // Inline Notice Banner
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const showNotice = useCallback((type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    setTimeout(() => {
      setNotice(prev => (prev?.text === text ? null : prev));
    }, 3800);
  }, []);

  // Log Cycle Drawer State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [updatingSporeId, setUpdatingSporeId] = useState<string | null>(null);

  const defaultOperator =
    staff.find(s => s.branchId === activeBranchId || s.branchId === 'all')?.name || '';

  const [formData, setFormData] = useState({
    cycleNumber: '',
    autoclaveUnit: 'Class-B Autoclave 1 (24L)',
    cassetteInput: '',
    temperatureCelsius: 134,
    pressurePsi: 30,
    durationMinutes: 18,
    chemicalIndicatorResult: 'pass' as 'pass' | 'fail',
    sporeTestResult: 'pending' as 'pass' | 'fail' | 'pending',
    operatorName: defaultOperator,
    notes: ''
  });

  const fetchCycles = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient(
        `/api/dental/sterilization?branchId=${encodeURIComponent(activeBranchId)}`
      );
      const list = res?.cycles || res?.logs || res?.records || res?.sterilizationLogs || [];
      if (Array.isArray(list)) {
        setCycles(list);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not load sterilization log';
      showNotice('error', msg);
    } finally {
      setLoading(false);
    }
  }, [activeBranchId, showNotice]);

  useEffect(() => {
    let active = true;
    apiClient(`/api/dental/sterilization?branchId=${encodeURIComponent(activeBranchId)}`)
      .then(res => {
        const list = res?.cycles || res?.logs || res?.records || res?.sterilizationLogs || [];
        if (active && Array.isArray(list)) {
          setCycles(list);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          const msg = err instanceof Error ? err.message : 'Could not load sterilization log';
          showNotice('error', msg);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeBranchId, showNotice]);

  useEffect(() => {
    if (!isModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isModalOpen]);

  const handleOpenLogModal = () => {
    const todayStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const suggestedCycle = `CYC-${todayStamp}-${String(cycles.length + 1).padStart(2, '0')}`;
    setFormData({
      cycleNumber: suggestedCycle,
      autoclaveUnit: 'Class-B Autoclave 1 (24L)',
      cassetteInput: '',
      temperatureCelsius: 134,
      pressurePsi: 30,
      durationMinutes: 18,
      chemicalIndicatorResult: 'pass',
      sporeTestResult: 'pending',
      operatorName: defaultOperator,
      notes: ''
    });
    setIsModalOpen(true);
  };

  const handleTogglePresetCassette = (label: string) => {
    const current = formData.cassetteInput
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    if (current.includes(label)) {
      setFormData({
        ...formData,
        cassetteInput: current.filter(c => c !== label).join(', ')
      });
    } else {
      setFormData({
        ...formData,
        cassetteInput: [...current, label].join(', ')
      });
    }
  };

  const handleLogCycle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.cycleNumber.trim() || !formData.autoclaveUnit.trim()) {
      showNotice('error', 'Cycle number and autoclave unit are required');
      return;
    }

    const cassetteIds = formData.cassetteInput
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);

    setIsSubmitting(true);
    try {
      await apiClient('/api/dental/sterilization', {
        method: 'POST',
        body: JSON.stringify({
          branchId: activeBranchId !== 'all' ? activeBranchId : 'branch_calicut',
          cycleNumber: formData.cycleNumber.trim(),
          autoclaveUnit: formData.autoclaveUnit.trim(),
          cassetteIds,
          temperatureCelsius: Number(formData.temperatureCelsius) || 134,
          pressurePsi: Number(formData.pressurePsi) || 30,
          durationMinutes: Number(formData.durationMinutes) || 18,
          chemicalIndicatorResult: formData.chemicalIndicatorResult,
          sporeTestResult: formData.sporeTestResult,
          operatorName: formData.operatorName.trim() || 'Clinical Assistant',
          notes: formData.notes.trim() || undefined
        })
      });
      setIsModalOpen(false);
      showNotice('success', `Logged sterilization cycle ${formData.cycleNumber}`);
      fetchCycles();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not log sterilization cycle';
      showNotice('error', msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateSporeResult = async (
    cycleId: string,
    sporeTestResult: 'pass' | 'fail' | 'pending'
  ) => {
    setUpdatingSporeId(cycleId);
    try {
      await apiClient(`/api/dental/sterilization/${cycleId}`, {
        method: 'PATCH',
        body: JSON.stringify({ sporeTestResult })
      });
      setCycles(prev =>
        prev.map(c => (c._id === cycleId ? { ...c, sporeTestResult } : c))
      );
      showNotice('success', `Spore test updated to ${formatResultLabel(sporeTestResult)}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not update spore test result';
      showNotice('error', msg);
    } finally {
      setUpdatingSporeId(null);
    }
  };

  const handleDeleteCycle = async (cycle: SterilizationCycleRecord) => {
    try {
      await apiClient(`/api/dental/sterilization/${cycle._id}`, {
        method: 'DELETE'
      });
      setConfirmDeleteId(null);
      showNotice('success', `Removed cycle ${cycle.cycleNumber}`);
      fetchCycles();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not delete cycle';
      showNotice('error', msg);
    }
  };

  const handleExportNABHLog = () => {
    if (cycles.length === 0) return;
    const headers = [
      'Cycle Number',
      'Branch',
      'Autoclave Unit',
      'Cassettes',
      'Temp (C)',
      'Pressure (PSI)',
      'Duration (min)',
      'Chemical Indicator',
      'Spore Test',
      'Operator',
      'Logged At',
      'Notes'
    ];
    const rows = cycles.map(c => [
      `"${c.cycleNumber}"`,
      `"${activeBranchName}"`,
      `"${c.autoclaveUnit}"`,
      `"${(c.cassetteIds || []).join(' | ')}"`,
      c.temperatureCelsius,
      c.pressurePsi,
      c.durationMinutes,
      `"${formatResultLabel(c.chemicalIndicatorResult)}"`,
      `"${formatResultLabel(c.sporeTestResult)}"`,
      `"${c.operatorName || ''}"`,
      `"${c.signedOffAt || c.loggedAt || c.createdAt || ''}"`,
      `"${(c.notes || '').replace(/"/g, '""')}"`
    ]);
    const csv =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csv));
    link.setAttribute(
      'download',
      `nabh_sterilization_log_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showNotice('success', 'Exported NABH Sterilization Audit CSV');
  };

  // Metrics
  const totalCycles = cycles.length;
  const chemPassCount = cycles.filter(c => c.chemicalIndicatorResult === 'pass').length;
  const sporePendingCount = cycles.filter(c => c.sporeTestResult === 'pending').length;
  const sporeFailCount = cycles.filter(c => c.sporeTestResult === 'fail').length;
  const uniqueUnitsCount = new Set(cycles.map(c => c.autoclaveUnit).filter(Boolean)).size;

  const filteredCycles = cycles.filter(c => {
    const matchesSpore = sporeFilter === 'all' || c.sporeTestResult === sporeFilter;
    const q = searchQuery.toLowerCase().trim();
    const matchesSearch =
      !q ||
      c.cycleNumber.toLowerCase().includes(q) ||
      c.autoclaveUnit.toLowerCase().includes(q) ||
      (c.operatorName && c.operatorName.toLowerCase().includes(q)) ||
      (c.cassetteIds || []).some(id => id.toLowerCase().includes(q));
    return matchesSpore && matchesSearch;
  });

  const inputClass =
    'w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/[0.12] bg-slate-50 dark:bg-[#24242B] text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-teal-500';

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-4">
        {/* Print-only NABH Compliance Header */}
        <div className="hidden print:block pb-4 border-b border-slate-300">
          <h1 className="text-lg font-bold text-slate-900">
            NABH CSSD Autoclave Sterilization & Biological Spore Daily Log
          </h1>
          <p className="text-xs text-slate-600 mt-1">
            Branch: {activeBranchName} · Generated {new Date().toLocaleString('en-IN')}
          </p>
        </div>

        {/* Inline Notice Banner */}
        <AnimatePresence>
          {notice && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className={`px-4 py-2.5 rounded-2xl border text-xs font-medium flex items-center justify-between gap-2 print:hidden ${
                notice.type === 'success'
                  ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-200'
                  : 'bg-rose-50/90 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-800 dark:text-rose-200'
              }`}
            >
              <div className="flex items-center gap-2">
                {notice.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{notice.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                aria-label="Dismiss message"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
            <span className="text-xs font-medium text-slate-500 dark:text-zinc-400 block">
              Logged Autoclave Cycles
            </span>
            <div className="text-xl font-semibold tabular-nums text-slate-900 dark:text-zinc-100 mt-1">
              {totalCycles} Cycles
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
            <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 block">
              Chemical Indicator Pass
            </span>
            <div className="text-xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
              {chemPassCount} / {totalCycles}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
            <span className="text-xs font-medium text-amber-600 dark:text-amber-400 block">
              Spore Tests Pending / Failed
            </span>
            <div className="text-xl font-semibold tabular-nums text-amber-600 dark:text-amber-400 mt-1">
              {sporePendingCount} Pending
              {sporeFailCount > 0 ? ` · ${sporeFailCount} Fail` : ''}
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
            <span className="text-xs font-medium text-teal-600 dark:text-teal-400 block">
              Active Autoclave Units
            </span>
            <div className="text-xl font-semibold tabular-nums text-teal-700 dark:text-teal-300 mt-1">
              {uniqueUnitsCount} Units
            </div>
          </div>
        </div>

        {/* Action & Filter Toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white dark:bg-[#1C1C22] p-4 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] print:hidden">
          <div className="flex flex-wrap items-center gap-3 flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search cycle number, autoclave, cassette, or operator"
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#24242B] text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-teal-500"
              />
            </div>

            <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-[#24242B]">
              {(['all', 'pending', 'pass', 'fail'] as const).map(status => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setSporeFilter(status)}
                  className={`px-3 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                    sporeFilter === status
                      ? 'bg-white dark:bg-[#121216] text-teal-700 dark:text-teal-300 shadow-xs'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                  }`}
                >
                  {status === 'all' ? 'All Spore' : formatResultLabel(status)}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportNABHLog}
              disabled={cycles.length === 0}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-700 dark:text-zinc-200 text-xs font-medium flex items-center gap-1.5 transition cursor-pointer disabled:opacity-40"
              title="Export NABH Daily Log CSV"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-700 dark:text-zinc-200 text-xs font-medium flex items-center gap-1.5 transition cursor-pointer"
              title="Print NABH Daily Log"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print SOP Log</span>
            </button>

            <button
              type="button"
              onClick={fetchCycles}
              className="p-2 rounded-xl border border-slate-200 dark:border-white/[0.1] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-600 dark:text-zinc-300 transition cursor-pointer"
              title="Refresh Sterilization Cycles"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={handleOpenLogModal}
              className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs flex items-center gap-1.5 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Log Sterilization Cycle</span>
            </button>
          </div>
        </div>

        {/* Sterilization Cycles Table */}
        <div className="bg-white dark:bg-[#1C1C22] rounded-2xl border border-slate-200/80 dark:border-white/[0.08] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-[#24242B] border-b border-slate-100 dark:border-white/[0.06] text-slate-500 dark:text-zinc-400 text-xs font-semibold">
                <tr>
                  <th className="py-3 px-4 font-semibold">Cycle and Autoclave Unit</th>
                  <th className="py-3 px-4 font-semibold">Instrument Cassettes</th>
                  <th className="py-3 px-4 font-semibold">Cycle Parameters</th>
                  <th className="py-3 px-4 font-semibold">Chemical Indicator</th>
                  <th className="py-3 px-4 font-semibold">Spore Test</th>
                  <th className="py-3 px-4 font-semibold">Operator</th>
                  <th className="py-3 px-4 text-right font-semibold print:hidden">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] text-slate-700 dark:text-zinc-300">
                {loading ? (
                  Array.from({ length: 4 }).map((_, i) => (
                    <tr key={i} className="animate-pulse">
                      <td className="py-3 px-4">
                        <div className="h-3.5 bg-slate-200 dark:bg-[#24242B] rounded w-36 mb-1" />
                        <div className="h-2.5 bg-slate-100 dark:bg-[#24242B] rounded w-24" />
                      </td>
                      <td className="py-3 px-4">
                        <div className="h-3 bg-slate-200 dark:bg-[#24242B] rounded w-32" />
                      </td>
                      <td className="py-3 px-4">
                        <div className="h-3 bg-slate-200 dark:bg-[#24242B] rounded w-24" />
                      </td>
                      <td className="py-3 px-4">
                        <div className="h-4 bg-slate-200 dark:bg-[#24242B] rounded w-14" />
                      </td>
                      <td className="py-3 px-4">
                        <div className="h-6 bg-slate-200 dark:bg-[#24242B] rounded w-24" />
                      </td>
                      <td className="py-3 px-4">
                        <div className="h-3 bg-slate-200 dark:bg-[#24242B] rounded w-20" />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="h-6 bg-slate-200 dark:bg-[#24242B] rounded w-12 ml-auto" />
                      </td>
                    </tr>
                  ))
                ) : filteredCycles.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500 dark:text-zinc-400">
                      No autoclave sterilization cycles recorded for {activeBranchName}.
                    </td>
                  </tr>
                ) : (
                  filteredCycles.map(cycle => {
                    const isConfirmingDelete = confirmDeleteId === cycle._id;
                    const timestamp = cycle.signedOffAt || cycle.loggedAt || cycle.createdAt;

                    return (
                      <tr
                        key={cycle._id}
                        className="hover:bg-slate-50/60 dark:hover:bg-[#24242B]/60 transition"
                      >
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 dark:text-zinc-100 tabular-nums">
                            {cycle.cycleNumber}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                            {cycle.autoclaveUnit}
                            {timestamp
                              ? ` · ${new Date(timestamp).toLocaleDateString('en-IN', {
                                  day: '2-digit',
                                  month: 'short',
                                  hour: '2-digit',
                                  minute: '2-digit'
                                })}`
                              : ''}
                          </div>
                        </td>

                        <td className="py-3 px-4 max-w-xs">
                          <div className="text-xs text-slate-800 dark:text-zinc-200">
                            {(cycle.cassetteIds || []).length > 0
                              ? cycle.cassetteIds.join(', ')
                              : 'General instrument load'}
                          </div>
                          {cycle.notes && (
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                              {cycle.notes}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-4 tabular-nums">
                          <div className="flex items-center gap-2 text-slate-800 dark:text-zinc-200 font-medium">
                            <span className="inline-flex items-center gap-1">
                              <Thermometer className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                              {cycle.temperatureCelsius}°C
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Gauge className="w-3.5 h-3.5 text-slate-400" />
                              {cycle.pressurePsi} PSI
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                            {cycle.durationMinutes} min sterilization hold
                          </div>
                        </td>

                        <td className="py-3 px-4">
                          {cycle.chemicalIndicatorResult === 'pass' ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Pass</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Fail</span>
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <select
                              value={cycle.sporeTestResult}
                              disabled={updatingSporeId === cycle._id}
                              onChange={e =>
                                handleUpdateSporeResult(
                                  cycle._id,
                                  e.target.value as 'pass' | 'fail' | 'pending'
                                )
                              }
                              className={`px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer focus:outline-none ${
                                cycle.sporeTestResult === 'pass'
                                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300'
                                  : cycle.sporeTestResult === 'fail'
                                  ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300'
                                  : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60 text-amber-700 dark:text-amber-300'
                              }`}
                            >
                              <option value="pending">Pending</option>
                              <option value="pass">Pass</option>
                              <option value="fail">Fail</option>
                            </select>
                            {cycle.sporeTestResult === 'pending' && (
                              <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0 print:hidden" />
                            )}
                          </div>
                        </td>

                        <td className="py-3 px-4 font-medium text-slate-800 dark:text-zinc-200">
                          {cycle.operatorName || 'Clinical Staff'}
                        </td>

                        <td className="py-3 px-4 text-right print:hidden">
                          {isConfirmingDelete ? (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleDeleteCycle(cycle)}
                                className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 rounded-lg text-[11px] font-medium text-slate-500 dark:text-zinc-400 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(cycle._id)}
                              className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition cursor-pointer"
                              title="Delete Sterilization Record"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Log Autoclave Cycle Liquid Glass Sheet (Zero Dark Scrim) */}
        <AnimatePresence>
          {isModalOpen && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4"
              onMouseDown={e => {
                if (e.target === e.currentTarget) setIsModalOpen(false);
              }}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.97, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: 10 }}
                transition={SHEET_SPRING}
                className="bg-white/92 dark:bg-[#1C1C22]/92 backdrop-blur-2xl rounded-3xl border border-slate-200/90 dark:border-white/[0.12] max-w-lg w-full max-h-[90vh] flex flex-col shadow-[0_24px_60px_-12px_rgba(15,23,42,0.25)] dark:shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)] overflow-hidden"
              >
                <div className="px-5 py-4 shrink-0 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-teal-600 text-white flex items-center justify-center">
                      <ShieldCheck className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-sm text-slate-900 dark:text-zinc-100">
                        Log Autoclave Sterilization Cycle
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-zinc-400">
                        Record Class-B cycle temperature, PSI, chemical integrator, and spore audit
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleLogCycle} className="px-5 pb-5 overflow-y-auto space-y-3 flex-1">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        Cycle Number *
                      </label>
                      <input
                        type="text"
                        required
                        value={formData.cycleNumber}
                        onChange={e => setFormData({ ...formData, cycleNumber: e.target.value })}
                        placeholder="e.g. CYC-20261117-01"
                        className={`${inputClass} tabular-nums`}
                      />
                    </div>

                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        Autoclave Unit *
                      </label>
                      <input
                        type="text"
                        required
                        value={formData.autoclaveUnit}
                        onChange={e => setFormData({ ...formData, autoclaveUnit: e.target.value })}
                        placeholder="e.g. Class-B Autoclave 1 (24L)"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                      Instrument Cassette IDs (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={formData.cassetteInput}
                      onChange={e => setFormData({ ...formData, cassetteInput: e.target.value })}
                      placeholder="e.g. CAS-RCT-01, CAS-SURG-02"
                      className={inputClass}
                    />
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {PRESET_CASSETTES.map(label => {
                        const active = formData.cassetteInput
                          .split(',')
                          .map(s => s.trim())
                          .includes(label);
                        return (
                          <button
                            key={label}
                            type="button"
                            onClick={() => handleTogglePresetCassette(label)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition cursor-pointer ${
                              active
                                ? 'bg-teal-600 text-white border-teal-600'
                                : 'bg-slate-50 dark:bg-[#24242B] text-slate-600 dark:text-zinc-300 border-slate-200 dark:border-white/[0.1]'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        Temperature (°C)
                      </label>
                      <input
                        type="number"
                        required
                        min={100}
                        max={160}
                        value={formData.temperatureCelsius}
                        onChange={e =>
                          setFormData({ ...formData, temperatureCelsius: Number(e.target.value) })
                        }
                        className={`${inputClass} tabular-nums`}
                      />
                    </div>

                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        Pressure (PSI)
                      </label>
                      <input
                        type="number"
                        required
                        min={10}
                        max={60}
                        value={formData.pressurePsi}
                        onChange={e =>
                          setFormData({ ...formData, pressurePsi: Number(e.target.value) })
                        }
                        className={`${inputClass} tabular-nums`}
                      />
                    </div>

                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        Duration (min)
                      </label>
                      <input
                        type="number"
                        required
                        min={3}
                        max={120}
                        value={formData.durationMinutes}
                        onChange={e =>
                          setFormData({ ...formData, durationMinutes: Number(e.target.value) })
                        }
                        className={`${inputClass} tabular-nums`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        Chemical Indicator (Class 5)
                      </label>
                      <select
                        value={formData.chemicalIndicatorResult}
                        onChange={e =>
                          setFormData({
                            ...formData,
                            chemicalIndicatorResult: e.target.value as 'pass' | 'fail'
                          })
                        }
                        className={`${inputClass} cursor-pointer`}
                      >
                        <option value="pass">Pass (Color Shift Verified)</option>
                        <option value="fail">Fail (Quarantine Load)</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                        Biological Spore Test
                      </label>
                      <select
                        value={formData.sporeTestResult}
                        onChange={e =>
                          setFormData({
                            ...formData,
                            sporeTestResult: e.target.value as 'pass' | 'fail' | 'pending'
                          })
                        }
                        className={`${inputClass} cursor-pointer`}
                      >
                        <option value="pending">Pending Incubation</option>
                        <option value="pass">Pass (Negative Growth)</option>
                        <option value="fail">Fail (Action Required)</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                      Operator / Dental Nurse *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.operatorName}
                      onChange={e => setFormData({ ...formData, operatorName: e.target.value })}
                      placeholder="Name of sterilization operator"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                      Validation Notes
                    </label>
                    <textarea
                      rows={2}
                      value={formData.notes}
                      onChange={e => setFormData({ ...formData, notes: e.target.value })}
                      placeholder="Bowie-Dick test result, biological strip lot, or load remarks"
                      className={`${inputClass} resize-none`}
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsModalOpen(false)}
                      className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] text-xs text-slate-600 dark:text-zinc-300 font-medium cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs transition cursor-pointer flex items-center gap-1.5 disabled:opacity-40"
                    >
                      {isSubmitting ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <FlaskConical className="w-3.5 h-3.5" />
                      )}
                      <span>Log Cycle</span>
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
};

export default SterilizationLogView;
