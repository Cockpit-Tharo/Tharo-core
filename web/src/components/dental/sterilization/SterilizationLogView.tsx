'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import { useBranch } from '@/context/BranchContext';
import { apiClient } from '@/lib/api';
import {
  TAB_SPRING,
  DENTAL_INPUT_CLASS,
  DENTAL_CHECKBOX_CLASS,
  downloadCsvFile,
  printDentalDocument
} from '../shared/DentalMotionAndUI';
import { DentalSplitInspector } from '../shared/DentalInspectorContext';
import { DentalActionMenu } from '../shared/DentalActionPopover';
import { DentalSelect } from '../shared/DentalSelect';
import {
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
  FlaskConical,
  Edit2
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

  const operatorChoices = useMemo(() => {
    const branchStaff = staff.filter(
      s => activeBranchId === 'all' || s.branchId === activeBranchId || s.branchId === 'all'
    );
    return branchStaff.length > 0 ? branchStaff : staff;
  }, [staff, activeBranchId]);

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

  // Split Inspector State (Create / Edit Cycle)
  const [isInspectorOpen, setIsInspectorOpen] = useState(false);
  const [editingCycle, setEditingCycle] = useState<SterilizationCycleRecord | null>(null);
  const [useCustomOperator, setUseCustomOperator] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [updatingSporeId, setUpdatingSporeId] = useState<string | null>(null);

  const defaultOperator = operatorChoices[0]?.name || '';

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

  const handleOpenLogInspector = () => {
    const todayStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const suggestedCycle = `CYC-${todayStamp}-${String(cycles.length + 1).padStart(2, '0')}`;
    const firstOperator = operatorChoices[0]?.name || '';
    setEditingCycle(null);
    setUseCustomOperator(operatorChoices.length === 0);
    setFormData({
      cycleNumber: suggestedCycle,
      autoclaveUnit: 'Class-B Autoclave 1 (24L)',
      cassetteInput: '',
      temperatureCelsius: 134,
      pressurePsi: 30,
      durationMinutes: 18,
      chemicalIndicatorResult: 'pass',
      sporeTestResult: 'pending',
      operatorName: firstOperator,
      notes: ''
    });
    setIsInspectorOpen(true);
  };

  const handleOpenEditInspector = (cycle: SterilizationCycleRecord) => {
    const matchesStaff = operatorChoices.some(s => s.name === cycle.operatorName);
    setEditingCycle(cycle);
    setUseCustomOperator(!matchesStaff);
    setFormData({
      cycleNumber: cycle.cycleNumber,
      autoclaveUnit: cycle.autoclaveUnit,
      cassetteInput: (cycle.cassetteIds || []).join(', '),
      temperatureCelsius: cycle.temperatureCelsius,
      pressurePsi: cycle.pressurePsi,
      durationMinutes: cycle.durationMinutes,
      chemicalIndicatorResult: cycle.chemicalIndicatorResult,
      sporeTestResult: cycle.sporeTestResult,
      operatorName: cycle.operatorName || '',
      notes: cycle.notes || ''
    });
    setIsInspectorOpen(true);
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

  const handleSaveCycle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.cycleNumber.trim() || !formData.autoclaveUnit.trim()) {
      showNotice('error', 'Cycle number and autoclave unit are required');
      return;
    }

    const cassetteIds = formData.cassetteInput
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);

    const payload = {
      branchId: activeBranchId !== 'all' ? activeBranchId : 'branch_calicut',
      cycleNumber: formData.cycleNumber.trim(),
      autoclaveUnit: formData.autoclaveUnit.trim(),
      cassetteIds,
      temperatureCelsius: Number(formData.temperatureCelsius) || 134,
      pressurePsi: Number(formData.pressurePsi) || 30,
      durationMinutes: Number(formData.durationMinutes) || 18,
      chemicalIndicatorResult: formData.chemicalIndicatorResult,
      sporeTestResult: formData.sporeTestResult,
      operatorName: formData.operatorName.trim() || 'Clinical Staff',
      notes: formData.notes.trim() || undefined
    };

    setIsSubmitting(true);
    try {
      if (editingCycle) {
        await apiClient(`/api/dental/sterilization/${editingCycle._id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload)
        });
        showNotice('success', `Updated sterilization cycle ${payload.cycleNumber}`);
      } else {
        await apiClient('/api/dental/sterilization', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        showNotice('success', `Logged sterilization cycle ${payload.cycleNumber}`);
      }
      setIsInspectorOpen(false);
      fetchCycles();
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : editingCycle
          ? 'Could not update sterilization cycle'
          : 'Could not log sterilization cycle';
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
      if (editingCycle?._id === cycleId) {
        setEditingCycle(prev => (prev ? { ...prev, sporeTestResult } : prev));
        setFormData(prev => ({ ...prev, sporeTestResult }));
      }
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
      if (editingCycle?._id === cycle._id) {
        setIsInspectorOpen(false);
      }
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
      c.cycleNumber,
      activeBranchName,
      c.autoclaveUnit,
      (c.cassetteIds || []).join(' | '),
      c.temperatureCelsius,
      c.pressurePsi,
      c.durationMinutes,
      formatResultLabel(c.chemicalIndicatorResult),
      formatResultLabel(c.sporeTestResult),
      c.operatorName || '',
      c.signedOffAt || c.loggedAt || c.createdAt || '',
      c.notes || ''
    ]);
    downloadCsvFile(
      `nabh_sterilization_log_${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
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

  const selectedCassettesSet = useMemo(
    () =>
      new Set(
        formData.cassetteInput
          .split(',')
          .map(s => s.trim())
          .filter(Boolean)
      ),
    [formData.cassetteInput]
  );

  const inputClass = DENTAL_INPUT_CLASS;

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex items-start">
        <div className="flex-1 min-w-0">
          <div className="@container w-full min-w-0 space-y-4">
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
          <div className="grid grid-cols-2 @[560px]:grid-cols-4 gap-3 print:hidden">
            <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
              <span className="text-xs font-medium text-slate-500 dark:text-zinc-400 block">
                Logged Autoclave Cycles
              </span>
              <div className="text-xl font-semibold tabular-nums text-slate-900 dark:text-zinc-100 mt-1">
                {totalCycles}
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
                {sporePendingCount}
                {sporeFailCount > 0 ? ` (${sporeFailCount} Fail)` : ''}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08]">
              <span className="text-xs font-medium text-teal-600 dark:text-teal-400 block">
                Active Autoclave Units
              </span>
              <div className="text-xl font-semibold tabular-nums text-teal-700 dark:text-teal-300 mt-1">
                {uniqueUnitsCount}
              </div>
            </div>
          </div>

          {/* Action & Filter Toolbar */}
          <div className="flex flex-col @[940px]:flex-row @[940px]:items-center justify-between gap-3 bg-white dark:bg-[#1C1C22] p-3.5 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] print:hidden">
            <div className="flex flex-col @[640px]:flex-row @[640px]:items-center gap-2.5 flex-1 min-w-0">
              <div className="relative flex-1 min-w-[160px] @[640px]:max-w-sm">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search cycle number, autoclave, cassette, or operator"
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200/90 dark:border-white/12 bg-slate-50/90 dark:bg-[#24242B] text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none transition-[border-color,box-shadow]"
                />
              </div>

              <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#121216] border border-slate-200/70 dark:border-white/[0.08] max-w-full overflow-x-auto scrollbar-none shrink-0 self-start @[640px]:self-auto">
                {(['all', 'pending', 'pass', 'fail'] as const).map(status => {
                  const active = sporeFilter === status;
                  return (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setSporeFilter(status)}
                      className={`relative px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'text-teal-700 dark:text-teal-300'
                          : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="sterilization-spore-filter"
                          transition={TAB_SPRING}
                          className="absolute inset-0 rounded-lg bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/10 shadow-xs"
                        />
                      )}
                      <span className="relative z-10">
                        {status === 'all' ? 'All Spore' : formatResultLabel(status)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={handleExportNABHLog}
                disabled={cycles.length === 0}
                className="hidden @[840px]:inline-flex px-3 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-700 dark:text-zinc-200 text-xs font-medium items-center gap-1.5 transition cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>

              <button
                type="button"
                onClick={() => printDentalDocument()}
                className="hidden @[840px]:inline-flex px-3 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-700 dark:text-zinc-200 text-xs font-medium items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print SOP Log</span>
              </button>

              <button
                type="button"
                onClick={fetchCycles}
                className="p-2 rounded-xl border border-slate-200 dark:border-white/[0.1] hover:bg-slate-50 dark:hover:bg-[#24242B] text-slate-600 dark:text-zinc-300 transition cursor-pointer shrink-0"
                title="Refresh Sterilization Cycles"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>

              <div className="@[840px]:hidden shrink-0">
                <DentalActionMenu
                  ariaLabel="Sterilization log tools"
                  buttonClassName="w-8 h-8 rounded-xl bg-white dark:bg-[#1C1C22]"
                  items={[
                    {
                      id: 'print-sop',
                      label: 'Print SOP Log',
                      icon: <Printer className="w-3.5 h-3.5" />,
                      onClick: () => printDentalDocument()
                    },
                    {
                      id: 'export-csv',
                      label: 'Export CSV',
                      icon: <Download className="w-3.5 h-3.5" />,
                      disabled: cycles.length === 0,
                      onClick: handleExportNABHLog
                    }
                  ]}
                />
              </div>

              <button
                type="button"
                onClick={handleOpenLogInspector}
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>Log Sterilization Cycle</span>
              </button>
            </div>
          </div>

          {/* Printable NABH SOP Log Sheet */}
          <div className="dental-print-sheet space-y-4">
            <div className="hidden print:block pb-4 border-b border-slate-300">
              <h1 className="text-lg font-bold text-slate-900">
                NABH CSSD Autoclave Sterilization & Biological Spore Daily Log
              </h1>
              <p className="text-xs text-slate-600 mt-1">
                Branch: {activeBranchName} · Generated {new Date().toLocaleString('en-IN')}
              </p>
            </div>

            {/* Sterilization Cycles Desktop Table (Always shown in Print) */}
            <div className="hidden @[560px]:block print:block bg-white dark:bg-[#1C1C22] print:bg-white rounded-2xl border border-slate-200/80 dark:border-white/[0.08] print:border-slate-300 overflow-hidden">
              <div className="overflow-x-hidden print:overflow-visible">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-[#24242B] print:bg-slate-100 border-b border-slate-100 dark:border-white/[0.06] print:border-slate-300 text-slate-500 dark:text-zinc-400 print:text-slate-700 text-xs font-semibold">
                    <tr>
                      <th className="py-3 px-3 @[860px]:px-4 font-semibold">Cycle & Autoclave Unit</th>
                      <th className="hidden @[860px]:table-cell print:table-cell py-3 px-3 @[960px]:px-4 font-semibold">Instrument Cassettes</th>
                      <th className="hidden @[760px]:table-cell print:table-cell py-3 px-3 @[960px]:px-4 font-semibold whitespace-nowrap">Cycle Parameters</th>
                      <th className="py-3 px-3 @[860px]:px-4 font-semibold whitespace-nowrap">Chemical Indicator</th>
                      <th className="py-3 px-3 @[860px]:px-4 font-semibold whitespace-nowrap">Spore Test</th>
                      <th className="hidden @[960px]:table-cell print:table-cell py-3 px-4 font-semibold whitespace-nowrap">Operator</th>
                      <th className="py-3 pr-4 pl-2 text-right font-semibold whitespace-nowrap print:hidden">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] print:divide-slate-200 text-slate-700 dark:text-zinc-300 print:text-slate-800">
                    {loading ? (
                      Array.from({ length: 4 }).map((_, i) => (
                        <tr key={i} className="animate-pulse">
                          <td className="py-3 px-3 @[860px]:px-4">
                            <div className="h-3.5 bg-slate-200 dark:bg-[#24242B] rounded w-36 mb-1" />
                            <div className="h-2.5 bg-slate-100 dark:bg-[#24242B] rounded w-24" />
                          </td>
                          <td className="hidden @[860px]:table-cell py-3 px-3 @[960px]:px-4">
                            <div className="h-3 bg-slate-200 dark:bg-[#24242B] rounded w-32" />
                          </td>
                          <td className="hidden @[760px]:table-cell py-3 px-3 @[960px]:px-4">
                            <div className="h-3 bg-slate-200 dark:bg-[#24242B] rounded w-24" />
                          </td>
                          <td className="py-3 px-3 @[860px]:px-4">
                            <div className="h-4 bg-slate-200 dark:bg-[#24242B] rounded w-14" />
                          </td>
                          <td className="py-3 px-3 @[860px]:px-4">
                            <div className="h-6 bg-slate-200 dark:bg-[#24242B] rounded w-24" />
                          </td>
                          <td className="hidden @[960px]:table-cell py-3 px-4">
                            <div className="h-3 bg-slate-200 dark:bg-[#24242B] rounded w-20" />
                          </td>
                          <td className="py-3 pr-4 pl-2 text-right print:hidden">
                            <div className="h-6 bg-slate-200 dark:bg-[#24242B] rounded w-8 ml-auto" />
                          </td>
                        </tr>
                      ))
                    ) : filteredCycles.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-slate-500 dark:text-zinc-400">
                          No autoclave sterilization cycles recorded for {activeBranchName}
                        </td>
                      </tr>
                    ) : (
                      filteredCycles.map(cycle => {
                        const timestamp = cycle.signedOffAt || cycle.loggedAt || cycle.createdAt;
                        const isSelected = isInspectorOpen && editingCycle?._id === cycle._id;
                        const cassettesLabel =
                          (cycle.cassetteIds || []).length > 0
                            ? cycle.cassetteIds.join(', ')
                            : 'General instrument load';

                        return (
                          <tr
                            key={cycle._id}
                            onClick={() => handleOpenEditInspector(cycle)}
                            className={`transition cursor-pointer ${
                              isSelected
                                ? 'bg-teal-50/50 dark:bg-teal-950/20'
                                : 'hover:bg-slate-50/60 dark:hover:bg-[#24242B]/60'
                            }`}
                          >
                            <td className="py-3 px-3 @[860px]:px-4 min-w-0 max-w-[220px] @[960px]:max-w-none">
                              <div className="font-semibold text-slate-900 dark:text-zinc-100 print:text-slate-900 tabular-nums truncate">
                                {cycle.cycleNumber}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-zinc-400 print:text-slate-600 mt-0.5 truncate">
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
                              <div className="@[960px]:hidden print:hidden text-[11px] text-slate-400 dark:text-zinc-500 mt-0.5 tabular-nums truncate">
                                <span className="@[760px]:hidden">
                                  {cycle.temperatureCelsius}°C · {cycle.pressurePsi} PSI ·{' '}
                                  {cycle.durationMinutes}m ·{' '}
                                </span>
                                <span className="@[860px]:hidden">{cassettesLabel} · </span>
                                <span>{cycle.operatorName || 'Clinical Staff'}</span>
                              </div>
                            </td>

                            <td className="hidden @[860px]:table-cell print:table-cell py-3 px-3 @[960px]:px-4 max-w-xs">
                              <div className="text-xs text-slate-800 dark:text-zinc-200 print:text-slate-900">
                                {cassettesLabel}
                              </div>
                              {cycle.notes && (
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400 print:text-slate-600 truncate mt-0.5">
                                  {cycle.notes}
                                </div>
                              )}
                            </td>

                            <td className="hidden @[760px]:table-cell print:table-cell py-3 px-3 @[960px]:px-4 tabular-nums whitespace-nowrap">
                              <div className="flex items-center gap-2 text-slate-800 dark:text-zinc-200 print:text-slate-900 font-medium">
                                <span className="inline-flex items-center gap-1">
                                  <Thermometer className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                                  {cycle.temperatureCelsius}°C
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <Gauge className="w-3.5 h-3.5 text-slate-400" />
                                  {cycle.pressurePsi} PSI
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-zinc-400 print:text-slate-600 mt-0.5">
                                {cycle.durationMinutes} min sterilization hold
                              </div>
                            </td>

                            <td className="py-3 px-3 @[860px]:px-4 whitespace-nowrap">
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

                            <td className="py-3 px-3 @[860px]:px-4 whitespace-nowrap" onClick={e => e.stopPropagation()}>
                              <span className="hidden print:inline font-semibold text-slate-900">
                                {formatResultLabel(cycle.sporeTestResult)}
                              </span>
                              <div className="flex items-center gap-1.5 print:hidden">
                                <DentalSelect
                                  size="sm"
                                  searchable={false}
                                  minMenuWidth={130}
                                  disabled={updatingSporeId === cycle._id}
                                  value={cycle.sporeTestResult}
                                  ariaLabel={`Spore test status for cycle ${cycle.cycleNumber}`}
                                  onChange={val =>
                                    handleUpdateSporeResult(
                                      cycle._id,
                                      val as 'pass' | 'fail' | 'pending'
                                    )
                                  }
                                  triggerClassName={`font-semibold ${
                                    cycle.sporeTestResult === 'pass'
                                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300'
                                      : cycle.sporeTestResult === 'fail'
                                      ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300'
                                      : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60 text-amber-700 dark:text-amber-300'
                                  }`}
                                  options={[
                                    { value: 'pending', label: 'Pending' },
                                    { value: 'pass', label: 'Pass' },
                                    { value: 'fail', label: 'Fail' }
                                  ]}
                                />
                                {cycle.sporeTestResult === 'pending' && (
                                  <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                                )}
                              </div>
                            </td>

                            <td className="hidden @[960px]:table-cell print:table-cell py-3 px-4 font-medium text-slate-800 dark:text-zinc-200 print:text-slate-900">
                              {cycle.operatorName || 'Clinical Staff'}
                            </td>

                            <td className="py-3 pr-4 pl-2 text-right whitespace-nowrap print:hidden">
                              <div className="inline-flex justify-end">
                                <DentalActionMenu
                                  ariaLabel={`Actions for cycle ${cycle.cycleNumber}`}
                                  items={[
                                    {
                                      id: 'edit',
                                      label: 'Edit Cycle',
                                      icon: <Edit2 className="w-3.5 h-3.5" />,
                                      onClick: () => handleOpenEditInspector(cycle)
                                    },
                                    {
                                      id: 'mark_pass',
                                      label: 'Mark Spore Pass',
                                      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
                                      hidden: cycle.sporeTestResult === 'pass',
                                      onClick: () => handleUpdateSporeResult(cycle._id, 'pass')
                                    },
                                    {
                                      id: 'mark_fail',
                                      label: 'Mark Spore Fail',
                                      icon: <XCircle className="w-3.5 h-3.5" />,
                                      hidden: cycle.sporeTestResult === 'fail',
                                      onClick: () => handleUpdateSporeResult(cycle._id, 'fail')
                                    },
                                    {
                                      id: 'delete',
                                      label: 'Delete Cycle',
                                      icon: <Trash2 className="w-3.5 h-3.5" />,
                                      variant: 'danger',
                                      requireConfirm: true,
                                      confirmLabel: 'Confirm Delete',
                                      onClick: () => handleDeleteCycle(cycle)
                                    }
                                  ]}
                                />
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Mobile Sterilization Cards */}
            <div className="@[560px]:hidden print:hidden space-y-2.5">
              {loading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <div
                    key={i}
                    className="p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] space-y-2 animate-pulse"
                  >
                    <div className="h-3.5 bg-slate-200 dark:bg-[#24242B] rounded w-2/3" />
                    <div className="h-3 bg-slate-100 dark:bg-[#24242B] rounded w-1/2" />
                  </div>
                ))
              ) : filteredCycles.length === 0 ? (
                <div className="p-8 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] text-center text-xs text-slate-500 dark:text-zinc-400">
                  No autoclave sterilization cycles recorded for {activeBranchName}
                </div>
              ) : (
                filteredCycles.map(cycle => {
                  const timestamp = cycle.signedOffAt || cycle.loggedAt || cycle.createdAt;
                  const isSelected = isInspectorOpen && editingCycle?._id === cycle._id;
                  const cassettesLabel =
                    (cycle.cassetteIds || []).length > 0
                      ? cycle.cassetteIds.join(', ')
                      : 'General instrument load';

                  return (
                    <div
                      key={cycle._id}
                      onClick={() => handleOpenEditInspector(cycle)}
                      className={`p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border space-y-2.5 cursor-pointer ${
                        isSelected
                          ? 'border-slate-400 dark:border-white/30 bg-slate-50/70 dark:bg-white/[0.04]'
                          : 'border-slate-200/80 dark:border-white/[0.08]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-xs text-slate-900 dark:text-zinc-100 tabular-nums truncate">
                            {cycle.cycleNumber}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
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
                        </div>

                        <div onClick={e => e.stopPropagation()}>
                          <DentalActionMenu
                            ariaLabel={`Actions for cycle ${cycle.cycleNumber}`}
                            items={[
                              {
                                id: 'edit',
                                label: 'Edit Cycle',
                                icon: <Edit2 className="w-3.5 h-3.5" />,
                                onClick: () => handleOpenEditInspector(cycle)
                              },
                              {
                                id: 'mark_pass',
                                label: 'Mark Spore Pass',
                                icon: <CheckCircle2 className="w-3.5 h-3.5" />,
                                hidden: cycle.sporeTestResult === 'pass',
                                onClick: () => handleUpdateSporeResult(cycle._id, 'pass')
                              },
                              {
                                id: 'mark_fail',
                                label: 'Mark Spore Fail',
                                icon: <XCircle className="w-3.5 h-3.5" />,
                                hidden: cycle.sporeTestResult === 'fail',
                                onClick: () => handleUpdateSporeResult(cycle._id, 'fail')
                              },
                              {
                                id: 'delete',
                                label: 'Delete Cycle',
                                icon: <Trash2 className="w-3.5 h-3.5" />,
                                variant: 'danger',
                                requireConfirm: true,
                                confirmLabel: 'Confirm Delete',
                                onClick: () => handleDeleteCycle(cycle)
                              }
                            ]}
                          />
                        </div>
                      </div>

                      <div className="text-xs text-slate-700 dark:text-zinc-200">
                        {cassettesLabel}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                        <span className="inline-flex items-center gap-2">
                          <span className="inline-flex items-center gap-1">
                            <Thermometer className="w-3 h-3 text-teal-600 dark:text-teal-400" />
                            {cycle.temperatureCelsius}°C
                          </span>
                          <span>{cycle.pressurePsi} PSI</span>
                          <span>{cycle.durationMinutes} min</span>
                        </span>
                        <span className="font-medium text-slate-700 dark:text-zinc-300">
                          {cycle.operatorName || 'Clinical Staff'}
                        </span>
                      </div>

                      <div
                        className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-white/[0.06]"
                        onClick={e => e.stopPropagation()}
                      >
                        <div className="flex items-center gap-1.5 text-xs">
                          <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                            Chemical:
                          </span>
                          {cycle.chemicalIndicatorResult === 'pass' ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Pass</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-semibold text-rose-600 dark:text-rose-400">
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Fail</span>
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                            Spore:
                          </span>
                          <DentalSelect
                            size="sm"
                            searchable={false}
                            minMenuWidth={130}
                            align="right"
                            disabled={updatingSporeId === cycle._id}
                            value={cycle.sporeTestResult}
                            ariaLabel={`Spore test status for cycle ${cycle.cycleNumber}`}
                            onChange={val =>
                              handleUpdateSporeResult(
                                cycle._id,
                                val as 'pass' | 'fail' | 'pending'
                              )
                            }
                            triggerClassName={`font-semibold ${
                              cycle.sporeTestResult === 'pass'
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300'
                                : cycle.sporeTestResult === 'fail'
                                ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300'
                                : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60 text-amber-700 dark:text-amber-300'
                            }`}
                            options={[
                              { value: 'pending', label: 'Pending' },
                              { value: 'pass', label: 'Pass' },
                              { value: 'fail', label: 'Fail' }
                            ]}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
          </div>
        </div>

        {/* Non-blocking Split Inspector for Log / Edit Sterilization Cycle */}
        <DentalSplitInspector
          isOpen={isInspectorOpen}
          onClose={() => setIsInspectorOpen(false)}
          title={editingCycle ? 'Edit Sterilization Cycle' : 'Log Sterilization Cycle'}
          subtitle={
            editingCycle
              ? `Cycle ${editingCycle.cycleNumber}`
              : 'Record Class-B cycle temperature, PSI, chemical integrator, and spore audit'
          }
          panelKey={editingCycle ? `cycle-${editingCycle._id}` : 'cycle-new'}
          footer={
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsInspectorOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/[0.1] text-xs text-slate-600 dark:text-zinc-300 font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="sterilization-cycle-form"
                disabled={isSubmitting}
                className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs transition cursor-pointer flex items-center gap-1.5 disabled:opacity-40"
              >
                {isSubmitting ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FlaskConical className="w-3.5 h-3.5" />
                )}
                <span>{editingCycle ? 'Save Cycle Changes' : 'Log Cycle'}</span>
              </button>
            </div>
          }
        >
          <form id="sterilization-cycle-form" onSubmit={handleSaveCycle} className="space-y-3.5">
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

            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block">
                Instrument Cassette IDs (comma-separated)
              </label>
              <input
                type="text"
                value={formData.cassetteInput}
                onChange={e => setFormData({ ...formData, cassetteInput: e.target.value })}
                placeholder="e.g. CAS-RCT-01, CAS-SURG-02"
                className={inputClass}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                {PRESET_CASSETTES.map(label => {
                  const checked = selectedCassettesSet.has(label);
                  return (
                    <label
                      key={label}
                      className="flex items-center gap-2 text-xs text-slate-700 dark:text-zinc-300 cursor-pointer select-none"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => handleTogglePresetCassette(label)}
                        className={`${DENTAL_CHECKBOX_CLASS} shrink-0`}
                      />
                      <span className="truncate">{label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                  Temp (°C)
                </label>
                <input
                  type="number"
                  required
                  min={100}
                  max={200}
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
                  min={5}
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
                  min={1}
                  max={240}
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
                  Chemical Indicator
                </label>
                <DentalSelect
                  value={formData.chemicalIndicatorResult}
                  onChange={val =>
                    setFormData({
                      ...formData,
                      chemicalIndicatorResult: val as 'pass' | 'fail'
                    })
                  }
                  searchable={false}
                  className="w-full"
                  options={[
                    { value: 'pass', label: 'Pass (Verified)' },
                    { value: 'fail', label: 'Fail (Quarantine)' }
                  ]}
                />
              </div>

              <div>
                <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
                  Biological Spore Test
                </label>
                <DentalSelect
                  value={formData.sporeTestResult}
                  onChange={val =>
                    setFormData({
                      ...formData,
                      sporeTestResult: val as 'pass' | 'fail' | 'pending'
                    })
                  }
                  searchable={false}
                  className="w-full"
                  options={[
                    { value: 'pending', label: 'Pending Incubation' },
                    { value: 'pass', label: 'Pass (Negative Growth)' },
                    { value: 'fail', label: 'Fail (Action Required)' }
                  ]}
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block">
                Operator / Dental Nurse *
              </label>
              <DentalSelect
                value={useCustomOperator ? '__custom__' : formData.operatorName}
                onChange={val => {
                  if (val === '__custom__') {
                    setUseCustomOperator(true);
                    setFormData({ ...formData, operatorName: '' });
                  } else {
                    setUseCustomOperator(false);
                    setFormData({ ...formData, operatorName: val });
                  }
                }}
                searchable
                searchPlaceholder="Search clinic operator"
                placeholder="Select operator"
                className="w-full"
                options={[
                  ...operatorChoices.map(member => ({
                    value: member.name,
                    label: member.name,
                    sublabel: member.designation || undefined
                  })),
                  { value: '__custom__', label: 'Other / Custom Operator' }
                ]}
              />

              {useCustomOperator && (
                <input
                  type="text"
                  required
                  value={formData.operatorName}
                  onChange={e => setFormData({ ...formData, operatorName: e.target.value })}
                  placeholder="Enter operator full name"
                  className={inputClass}
                />
              )}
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
          </form>
        </DentalSplitInspector>
      </div>
    </MotionConfig>
  );
};

export default SterilizationLogView;
