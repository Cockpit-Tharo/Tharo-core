'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import { useBranch } from '@/context/BranchContext';
import { apiClient } from '@/lib/api';
import {
  DENTAL_INPUT_CLASS,
  DENTAL_CHECKBOX_CLASS,
  downloadCsvFile,
  printDentalDocument
} from '../shared/DentalMotionAndUI';
import { DentalSplitInspector } from '../shared/DentalInspectorContext';
import { DentalActionMenu } from '../shared/DentalActionPopover';
import { DentalSelect } from '../shared/DentalSelect';
import { DentalKpiCard, DentalKpiStrip } from '../shared/DentalKpiStrip';
import { DentalPagedForm, DentalPagedFormBlock } from '../shared/DentalPagedForm';
import {
  DentalAdaptiveFilterDrawer,
  DentalFilterDisclosureSection,
  DentalFiltersToggleButton,
  DentalListPagination,
  DentalToolbarBar,
  DentalToolbarOverflowMenu,
  DentalToolbarPrimaryButton,
  DentalToolbarSearch,
  DentalViewMode,
  paginateDentalItems,
  useDentalDynamicPageSize,
  useDentalFilterController
} from '../shared/DentalToolbarPrimitives';
import {
  Plus,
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
  Edit2,
  PanelLeftClose,
  Table as TableIcon,
  LayoutGrid,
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
  showKpiWidgets?: boolean;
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
  branches: propBranches,
  showKpiWidgets = true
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
  const [chemFilter, setChemFilter] = useState<'all' | 'pass' | 'fail'>('all');
  const [viewMode, setViewMode] = useState<DentalViewMode>('table');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [openFilterSections, setOpenFilterSections] = useState({ spore: true, chem: true });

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

  const filteredCycles = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return cycles.filter(c => {
      if (sporeFilter !== 'all' && c.sporeTestResult !== sporeFilter) return false;
      if (chemFilter !== 'all' && c.chemicalIndicatorResult !== chemFilter) return false;
      if (!q) return true;
      return (
        c.cycleNumber.toLowerCase().includes(q) ||
        c.autoclaveUnit.toLowerCase().includes(q) ||
        (c.operatorName && c.operatorName.toLowerCase().includes(q)) ||
        (c.cassetteIds || []).some(id => id.toLowerCase().includes(q))
      );
    });
  }, [cycles, sporeFilter, chemFilter, searchQuery]);

  const filterController = useDentalFilterController(
    'tharo_dental_sterilization_rail_open',
    true,
    isInspectorOpen
  );
  const dynamicPageSize = useDentalDynamicPageSize({
    viewMode,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: isInspectorOpen,
    hasKpiRow: showKpiWidgets,
    gridCardHeight: 205
  });
  const { pagedItems: pagedCycles, safePage: safeCyclePage } = paginateDentalItems(
    filteredCycles,
    currentPage,
    dynamicPageSize
  );
  const activeSterilizationFilterCount =
    (sporeFilter !== 'all' ? 1 : 0) + (chemFilter !== 'all' ? 1 : 0);

  const handleResetSterilizationFilters = () => {
    setSearchQuery('');
    setSporeFilter('all');
    setChemFilter('all');
    setCurrentPage(1);
  };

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

  const cycleFormBlocks: DentalPagedFormBlock[] = [
    {
      id: 'cyc-identity',
      content: (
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
      )
    },
    {
      id: 'cyc-cassette-input',
      content: (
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
        </div>
      )
    },
    {
      id: 'cyc-cassette-presets',
      content: (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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
      )
    },
    {
      id: 'cyc-params',
      content: (
        <div className="grid grid-cols-3 gap-2.5">
          <div>
            <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
              Temp (°C) *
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
              Pressure (PSI) *
            </label>
            <input
              type="number"
              required
              min={5}
              max={60}
              value={formData.pressurePsi}
              onChange={e => setFormData({ ...formData, pressurePsi: Number(e.target.value) })}
              className={`${inputClass} tabular-nums`}
            />
          </div>

          <div>
            <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block mb-1">
              Duration (min) *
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
      )
    },
    {
      id: 'cyc-indicators',
      content: (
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
              ariaLabel="Chemical indicator result"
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
              ariaLabel="Biological spore test result"
              className="w-full"
              options={[
                { value: 'pending', label: 'Pending Incubation' },
                { value: 'pass', label: 'Pass (Negative Growth)' },
                { value: 'fail', label: 'Fail (Action Required)' }
              ]}
            />
          </div>
        </div>
      )
    },
    {
      id: 'cyc-operator',
      content: (
        <div className="space-y-2">
          <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block">
            Operator / Dental Nurse *
          </label>
          <DentalSelect
            value={useCustomOperator ? '__custom__' : formData.operatorName}
            required
            ariaLabel="Operator or dental nurse"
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
      )
    },
    {
      id: 'cyc-notes',
      content: (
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
      )
    }
  ];

  return (
    <MotionConfig reducedMotion="user">
      <div className="@container w-full min-w-0 flex-1 min-h-0 flex flex-col gap-3.5">
        {/* Inline Notice Banner */}
        <AnimatePresence>
          {notice && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className={`shrink-0 px-4 py-2.5 rounded-2xl border text-xs font-medium flex items-center justify-between gap-2 print:hidden ${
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

        {/* Collapsible Metrics Strip */}
        <div className="print:hidden shrink-0">
          <DentalKpiStrip visible={showKpiWidgets} columns={4}>
            <DentalKpiCard
              label="Logged Autoclave Cycles"
              value={totalCycles}
              subtext={activeBranchName}
              onClick={handleResetSterilizationFilters}
              isActive={false}
            />
            <DentalKpiCard
              label="Chemical Indicator Pass"
              value={`${chemPassCount} / ${totalCycles}`}
              labelClassName="text-emerald-600 dark:text-emerald-400"
              valueClassName="text-emerald-600 dark:text-emerald-400"
              subtext="Strip verification ratio"
              onClick={() => {
                setChemFilter(prev => (prev === 'pass' ? 'all' : 'pass'));
                setCurrentPage(1);
              }}
              isActive={chemFilter === 'pass'}
            />
            <DentalKpiCard
              label="Spore Tests Pending / Failed"
              value={`${sporePendingCount}${sporeFailCount > 0 ? ` (${sporeFailCount} Fail)` : ''}`}
              labelClassName="text-amber-600 dark:text-amber-400"
              valueClassName="text-amber-600 dark:text-amber-400"
              subtext="Click to review pending spores"
              onClick={() => {
                setSporeFilter(prev => (prev === 'pending' ? 'all' : 'pending'));
                setCurrentPage(1);
              }}
              isActive={sporeFilter === 'pending'}
            />
            <DentalKpiCard
              label="Active Autoclave Units"
              value={uniqueUnitsCount}
              labelClassName="text-teal-700 dark:text-teal-400"
              valueClassName="text-teal-700 dark:text-teal-300"
              subtext="Log chamber cycle"
              onClick={handleOpenLogInspector}
            />
          </DentalKpiStrip>
        </div>

        {/* Split Workspace: Adaptive Filter Drawer + Cycles Table/Grid + Paged Cycle Inspector */}
        <div className="relative flex items-stretch flex-1 min-h-0 min-w-0">
          <div className="print:hidden contents">
            <DentalAdaptiveFilterDrawer
              mode={filterController.mode}
              isDockedOpen={filterController.isDockedOpen}
              isOverlayOpen={filterController.isOverlayOpen}
              onCloseOverlay={filterController.closeOverlay}
              ariaLabel="Sterilization filters"
            >
              <div className="px-3.5 py-2.5 border-b border-slate-200/75 dark:border-white/10 flex items-center justify-between gap-2 shrink-0">
                <span className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                  Filters
                </span>
                <button
                  type="button"
                  onClick={
                    filterController.mode === 'docked'
                      ? filterController.toggleFilters
                      : filterController.closeOverlay
                  }
                  aria-label="Close filters panel"
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:bg-white/70 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
                >
                  {filterController.mode === 'docked' ? (
                    <PanelLeftClose className="w-3.5 h-3.5" />
                  ) : (
                    <X className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto px-3 py-2.5 space-y-3">
                <DentalToolbarSearch
                  value={searchQuery}
                  onChange={val => {
                    setSearchQuery(val);
                    setCurrentPage(1);
                  }}
                  placeholder="Search cycle, autoclave, cassette..."
                />

                <DentalFilterDisclosureSection
                  title="Biological Spore"
                  isOpen={openFilterSections.spore}
                  onToggle={() =>
                    setOpenFilterSections(prev => ({ ...prev, spore: !prev.spore }))
                  }
                  summary={sporeFilter === 'all' ? 'All Spore' : formatResultLabel(sporeFilter)}
                  headerAction={
                    activeSterilizationFilterCount > 0 ? (
                      <button
                        type="button"
                        onClick={handleResetSterilizationFilters}
                        className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                      >
                        Reset
                      </button>
                    ) : undefined
                  }
                >
                  {(['all', 'pending', 'pass', 'fail'] as const).map(status => {
                    const active = sporeFilter === status;
                    const count =
                      status === 'all'
                        ? cycles.length
                        : cycles.filter(c => c.sporeTestResult === status).length;
                    return (
                      <button
                        key={status}
                        type="button"
                        onClick={() => {
                          setSporeFilter(status);
                          setCurrentPage(1);
                        }}
                        className={`w-full px-2.5 py-1.5 rounded-xl text-xs font-medium flex items-center justify-between transition cursor-pointer ${
                          active
                            ? 'bg-white dark:bg-[#24242B] text-teal-700 dark:text-teal-300 font-semibold shadow-2xs'
                            : 'text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                        }`}
                      >
                        <span className="truncate">
                          {status === 'all' ? 'All Spore' : formatResultLabel(status)}
                        </span>
                        <span className="text-[11px] text-slate-400 dark:text-zinc-500 tabular-nums">
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </DentalFilterDisclosureSection>

                <DentalFilterDisclosureSection
                  title="Chemical Indicator"
                  isOpen={openFilterSections.chem}
                  onToggle={() =>
                    setOpenFilterSections(prev => ({ ...prev, chem: !prev.chem }))
                  }
                  summary={chemFilter === 'all' ? 'All Results' : formatResultLabel(chemFilter)}
                >
                  {(['all', 'pass', 'fail'] as const).map(status => {
                    const active = chemFilter === status;
                    const count =
                      status === 'all'
                        ? cycles.length
                        : cycles.filter(c => c.chemicalIndicatorResult === status).length;
                    return (
                      <button
                        key={status}
                        type="button"
                        onClick={() => {
                          setChemFilter(status);
                          setCurrentPage(1);
                        }}
                        className={`w-full px-2.5 py-1.5 rounded-xl text-xs font-medium flex items-center justify-between transition cursor-pointer ${
                          active
                            ? 'bg-white dark:bg-[#24242B] text-teal-700 dark:text-teal-300 font-semibold shadow-2xs'
                            : 'text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                        }`}
                      >
                        <span className="truncate">
                          {status === 'all' ? 'All Chemical' : formatResultLabel(status)}
                        </span>
                        <span className="text-[11px] text-slate-400 dark:text-zinc-500 tabular-nums">
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </DentalFilterDisclosureSection>
              </div>
            </DentalAdaptiveFilterDrawer>
          </div>

          {/* Main Cycles Area */}
          <div className="flex-1 min-w-0 flex flex-col gap-3 min-h-0">
            <DentalToolbarBar className="shrink-0 print:hidden">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                {!filterController.isInlineDocked && (
                  <DentalFiltersToggleButton
                    isOpen={filterController.isFilterVisible}
                    onClick={filterController.toggleFilters}
                    activeCount={activeSterilizationFilterCount}
                    compact={filterController.isToolbarCompact}
                  />
                )}

                {!filterController.isFilterVisible && (
                  <DentalToolbarSearch
                    compact={filterController.isToolbarCompact}
                    value={searchQuery}
                    onChange={val => {
                      setSearchQuery(val);
                      setCurrentPage(1);
                    }}
                    placeholder="Search cycle, autoclave..."
                    className="w-40 @[640px]:w-52"
                  />
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <DentalListPagination
                  totalItems={filteredCycles.length}
                  currentPage={safeCyclePage}
                  pageSize={dynamicPageSize}
                  onPageChange={setCurrentPage}
                />

                <DentalToolbarOverflowMenu
                  items={[
                    {
                      id: 'refresh-cycles',
                      label: 'Refresh Cycles',
                      title: 'Refresh Cycles',
                      icon: <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />,
                      onClick: fetchCycles,
                    },
                    {
                      id: 'export-nabh-csv',
                      label: 'Export CSV',
                      title: 'Export CSV',
                      icon: <Download className="w-3.5 h-3.5" />,
                      disabled: cycles.length === 0,
                      onClick: handleExportNABHLog,
                    },
                    {
                      id: 'print-sop-log',
                      label: 'Print SOP Log',
                      title: 'Print SOP Log',
                      icon: <Printer className="w-3.5 h-3.5" />,
                      onClick: () => printDentalDocument(),
                    },
                  ]}
                  viewToggle={{
                    layoutId: 'dental-sterilization-view-mode',
                    ariaLabel: 'Sterilization view mode',
                    value: viewMode,
                    onChange: (next) => {
                      setViewMode(next as DentalViewMode);
                      setCurrentPage(1);
                    },
                    options: [
                      { value: 'table', label: 'Table View', icon: <TableIcon className="w-3.5 h-3.5 shrink-0" /> },
                      { value: 'grid', label: 'Grid View', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                    ],
                  }}
                />

                <DentalToolbarPrimaryButton
                  icon={<Plus className="w-3.5 h-3.5" />}
                  label="Log Cycle"
                  compact={filterController.isToolbarCompact}
                  onClick={handleOpenLogInspector}
                />
              </div>
            </DentalToolbarBar>

            {/* Scrollable Printable NABH SOP Log Area */}
            <div className="flex-1 min-h-0 overflow-y-auto print:overflow-visible pr-0.5">
              <div className="dental-print-sheet space-y-4">
                <div className="hidden print:block pb-4 border-b border-slate-300">
                  <h1 className="text-lg font-bold text-slate-900">
                    NABH CSSD Autoclave Sterilization & Biological Spore Daily Log
                  </h1>
                  <p className="text-xs text-slate-600 mt-1">
                    Branch: {activeBranchName} · Generated {new Date().toLocaleString('en-IN')}
                  </p>
                </div>

                {/* Grid View (hidden in @media print so full SOP table prints cleanly) */}
                {viewMode === 'grid' && (
                  <div className="print:hidden">
                    {loading ? (
                      <div className="grid grid-cols-1 @[520px]:grid-cols-2 @[860px]:grid-cols-3 gap-3 pb-2">
                        {Array.from({ length: 4 }).map((_, i) => (
                          <div
                            key={i}
                            className="p-4 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] space-y-2 animate-pulse"
                          >
                            <div className="h-4 bg-slate-200 dark:bg-[#24242B] rounded w-2/3" />
                            <div className="h-3 bg-slate-100 dark:bg-[#24242B] rounded w-1/2" />
                          </div>
                        ))}
                      </div>
                    ) : pagedCycles.length === 0 ? (
                      <div className="p-10 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] text-center text-xs text-slate-500 dark:text-zinc-400">
                        No autoclave sterilization cycles recorded for {activeBranchName}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 @[520px]:grid-cols-2 @[860px]:grid-cols-3 gap-3 pb-2">
                        {pagedCycles.map(cycle => {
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
                              className={`p-3.5 rounded-2xl bg-white dark:bg-[#1C1C22] border flex flex-col justify-between gap-2.5 cursor-pointer transition shadow-2xs ${
                                isSelected
                                  ? 'border-teal-600 dark:border-teal-500 ring-1 ring-teal-500/20'
                                  : 'border-slate-200/80 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/20'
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

                              <div className="text-xs text-slate-700 dark:text-zinc-200 line-clamp-2">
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
                                className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-white/[0.06]"
                                onClick={e => e.stopPropagation()}
                              >
                                <div className="flex items-center gap-1.5 text-xs">
                                  <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                                    Chem:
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
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Sterilization Cycles Desktop Table (Always shown in Print) */}
                <div
                  className={
                    viewMode === 'grid'
                      ? 'hidden print:block bg-white rounded-2xl border border-slate-300 overflow-hidden'
                      : 'hidden @[560px]:block print:block bg-white dark:bg-[#1C1C22] print:bg-white rounded-2xl border border-slate-200/80 dark:border-white/[0.08] print:border-slate-300 overflow-hidden'
                  }
                >
                  <div className="overflow-x-auto scrollbar-none print:overflow-visible">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 dark:bg-[#24242B] print:bg-slate-100 border-b border-slate-100 dark:border-white/[0.06] print:border-slate-300 text-slate-500 dark:text-zinc-400 print:text-slate-700 text-xs font-semibold">
                        <tr>
                          <th className="py-3 px-3 @[860px]:px-4 font-semibold">
                            Cycle &amp; Autoclave Unit
                          </th>
                          <th className="hidden @[860px]:table-cell print:table-cell py-3 px-3 @[960px]:px-4 font-semibold">
                            Instrument Cassettes
                          </th>
                          <th className="hidden @[760px]:table-cell print:table-cell py-3 px-3 @[960px]:px-4 font-semibold">
                            Cycle Parameters
                          </th>
                          <th className="py-3 px-3 @[860px]:px-4 font-semibold">
                            Chemical Indicator
                          </th>
                          <th className="py-3 px-3 @[860px]:px-4 font-semibold">
                            Spore Test
                          </th>
                          <th className="hidden @[960px]:table-cell print:table-cell py-3 px-4 font-semibold">
                            Operator
                          </th>
                          <th className="py-3 pr-4 pl-2 text-right font-semibold print:hidden">
                            Actions
                          </th>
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
                        ) : (viewMode === 'grid' ? filteredCycles : pagedCycles).length === 0 ? (
                          <tr>
                            <td
                              colSpan={7}
                              className="py-10 text-center text-slate-500 dark:text-zinc-400"
                            >
                              No autoclave sterilization cycles recorded for {activeBranchName}
                            </td>
                          </tr>
                        ) : (
                          (viewMode === 'grid' ? filteredCycles : pagedCycles).map(cycle => {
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
                                <td className="py-3 px-3 @[860px]:px-4 min-w-0">
                                  <div className="font-semibold text-slate-900 dark:text-zinc-100 print:text-slate-900 tabular-nums break-words leading-snug">
                                    {cycle.cycleNumber}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 print:text-slate-600 mt-0.5 break-words leading-snug">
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
                                  <div className="@[960px]:hidden print:hidden text-[11px] text-slate-400 dark:text-zinc-500 mt-0.5 tabular-nums break-words leading-snug">
                                    <span className="@[760px]:hidden">
                                      {cycle.temperatureCelsius}°C · {cycle.pressurePsi} PSI ·{' '}
                                      {cycle.durationMinutes}m ·{' '}
                                    </span>
                                    <span className="@[860px]:hidden">{cassettesLabel} · </span>
                                    <span>{cycle.operatorName || 'Clinical Staff'}</span>
                                  </div>
                                </td>

                                <td className="hidden @[860px]:table-cell print:table-cell py-3 px-3 @[960px]:px-4">
                                  <div className="text-xs text-slate-800 dark:text-zinc-200 print:text-slate-900 break-words leading-snug">
                                    {cassettesLabel}
                                  </div>
                                  {cycle.notes && (
                                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 print:text-slate-600 break-words leading-snug mt-0.5">
                                      {cycle.notes}
                                    </div>
                                  )}
                                </td>

                                <td className="hidden @[760px]:table-cell print:table-cell py-3 px-3 @[960px]:px-4 tabular-nums">
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-slate-800 dark:text-zinc-200 print:text-slate-900 font-medium">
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

                                <td className="py-3 px-3 @[860px]:px-4">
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

                                <td
                                  className="py-3 px-3 @[860px]:px-4"
                                  onClick={e => e.stopPropagation()}
                                >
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

                                <td className="py-3 pr-4 pl-2 text-right print:hidden">
                                  <div className="inline-flex flex-wrap justify-end">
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
                                          onClick: () =>
                                            handleUpdateSporeResult(cycle._id, 'pass')
                                        },
                                        {
                                          id: 'mark_fail',
                                          label: 'Mark Spore Fail',
                                          icon: <XCircle className="w-3.5 h-3.5" />,
                                          hidden: cycle.sporeTestResult === 'fail',
                                          onClick: () =>
                                            handleUpdateSporeResult(cycle._id, 'fail')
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
                {viewMode === 'table' && (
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
                    ) : pagedCycles.length === 0 ? (
                      <div className="p-8 rounded-2xl bg-white dark:bg-[#1C1C22] border border-slate-200/80 dark:border-white/[0.08] text-center text-xs text-slate-500 dark:text-zinc-400">
                        No autoclave sterilization cycles recorded for {activeBranchName}
                      </div>
                    ) : (
                      pagedCycles.map(cycle => {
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
                )}
              </div>
            </div>
          </div>

          {/* Right Paged Split Inspector for Log / Edit Sterilization Cycle */}
          <div className="print:hidden contents">
            <DentalSplitInspector
              isOpen={isInspectorOpen}
              onClose={() => setIsInspectorOpen(false)}
              title={editingCycle ? 'Edit Sterilization Cycle' : 'Log Sterilization Cycle'}
              subtitle={
                editingCycle
                  ? `Cycle ${editingCycle.cycleNumber}`
                  : 'Record Class-B cycle temperature, PSI, chemical integrator, and spore audit'
              }
              flushBody
              heightClassName="max-h-full"
              panelKey={editingCycle ? `cycle-${editingCycle._id}` : 'cycle-new'}
            >
              <DentalPagedForm
                blocks={cycleFormBlocks}
                resetKey={editingCycle ? `cycle-${editingCycle._id}` : 'cycle-new'}
                onSubmit={handleSaveCycle}
                onCancel={() => setIsInspectorOpen(false)}
                submitLabel={editingCycle ? 'Save Cycle Changes' : 'Log Cycle'}
                submittingLabel="Saving..."
                isSubmitting={isSubmitting}
                submitIcon={<FlaskConical className="w-3.5 h-3.5" />}
              />
            </DentalSplitInspector>
          </div>
        </div>
      </div>
    </MotionConfig>
  );
};

export default SterilizationLogView;
