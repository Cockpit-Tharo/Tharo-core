'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiClient } from '@/lib/api';
import {
  RealEstateMilestone,
  RealEstateProject,
  RealEstateSnag
} from '@/types/realEstate';
import {
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Edit3,
  FileSpreadsheet,
  Hammer,
  HardHat,
  Plus,
  Search,
  Send,
  ShieldAlert,
  Trash2,
  Wrench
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
  formatMoney,
  openPrintableHtml
} from '../shared/realEstateUtils';

export function DeveloperConstructionView() {
  const { toast, showToast, clearToast } = useReToast();
  const [activeSection, setActiveSection] = useState<'milestones' | 'snags'>('milestones');
  const [milestones, setMilestones] = useState<RealEstateMilestone[]>([]);
  const [snags, setSnags] = useState<RealEstateSnag[]>([]);
  const [projects, setProjects] = useState<RealEstateProject[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [projectFilter, setProjectFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [snagCategoryFilter, setSnagCategoryFilter] = useState('all');

  // Milestone Create/Edit Modal
  const [milestoneModalOpen, setMilestoneModalOpen] = useState(false);
  const [editingMilestone, setEditingMilestone] = useState<RealEstateMilestone | null>(null);
  const [savingMilestone, setSavingMilestone] = useState(false);
  const [msForm, setMsForm] = useState({
    projectId: '',
    projectName: 'Skyline Elysium Towers',
    tower: 'Tower A',
    name: '',
    sequence: 1,
    targetDate: '',
    status: 'Scheduled' as RealEstateMilestone['status'],
    progress: 0,
    paymentPercentage: 10,
    architectCert: 'Pending Architect Inspection',
    reraFormNumber: 'Form-1 Architect Cert',
    currency: 'INR' as 'INR' | 'AED',
    notes: ''
  });

  // Issue Demand Modal
  const [demandMilestone, setDemandMilestone] = useState<RealEstateMilestone | null>(null);
  const [issuingDemand, setIssuingDemand] = useState(false);
  const [demandForm, setDemandForm] = useState({
    dueDays: 15,
    paymentPercentage: 10,
    buyerName: '',
    buyerPhone: '',
    unitNumber: '',
    agreementValue: 35000000
  });

  // Snag Create/Edit Modal
  const [snagModalOpen, setSnagModalOpen] = useState(false);
  const [editingSnag, setEditingSnag] = useState<RealEstateSnag | null>(null);
  const [savingSnag, setSavingSnag] = useState(false);
  const [snagForm, setSnagForm] = useState({
    projectId: '',
    projectName: 'Skyline Elysium Towers',
    tower: 'Tower A',
    unitNumber: '',
    title: '',
    category: 'Civil & Masonry' as RealEstateSnag['category'],
    severity: 'Major' as RealEstateSnag['severity'],
    status: 'Open' as RealEstateSnag['status'],
    assignedContractor: '',
    notes: ''
  });

  // Confirm Delete
  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'milestone' | 'snag';
    id: string;
    label: string;
    anchorEl?: HTMLElement | null;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchData = useCallback(async (showSpinner = true) => {
    try {
      if (showSpinner) setLoading(true);
      const [msRes, snRes, prjRes] = await Promise.all([
        apiClient<{ success: boolean; milestones: RealEstateMilestone[] }>('/api/real-estate/milestones'),
        apiClient<{ success: boolean; snags: RealEstateSnag[] }>('/api/real-estate/snags'),
        apiClient<{ success: boolean; projects: RealEstateProject[] }>('/api/real-estate/projects').catch(() => ({
          success: true,
          projects: [] as RealEstateProject[]
        }))
      ]);
      if (msRes?.milestones) setMilestones(msRes.milestones);
      if (snRes?.snags) setSnags(snRes.snags);
      if (prjRes?.projects) setProjects(prjRes.projects);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load construction schedule.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void Promise.resolve().then(() => fetchData(false));
  }, [fetchData]);

  const projectNames = useMemo(() => {
    const set = new Set<string>();
    projects.forEach((p) => set.add(p.name));
    milestones.forEach((m) => set.add(m.projectName));
    snags.forEach((s) => set.add(s.projectName));
    return Array.from(set);
  }, [projects, milestones, snags]);

  const filteredMilestones = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return milestones.filter((m) => {
      if (projectFilter !== 'all' && m.projectName !== projectFilter) return false;
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (q) {
        const hay = `${m.name} ${m.projectName} ${m.tower} ${m.architectCert} ${m.targetDate}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [milestones, projectFilter, statusFilter, searchQuery]);

  const filteredSnags = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return snags.filter((s) => {
      if (projectFilter !== 'all' && s.projectName !== projectFilter) return false;
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (snagCategoryFilter !== 'all' && s.category !== snagCategoryFilter) return false;
      if (q) {
        const hay = `${s.title} ${s.unitNumber} ${s.projectName} ${s.assignedContractor} ${s.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [snags, projectFilter, statusFilter, snagCategoryFilter, searchQuery]);

  const kpis = useMemo(() => {
    const avgProgress =
      milestones.length > 0
        ? Math.round(milestones.reduce((acc, m) => acc + (m.progress || 0), 0) / milestones.length)
        : 0;
    const completedCount = milestones.filter((m) => m.status === 'Completed').length;
    const totalBilled = milestones.reduce((acc, m) => acc + (m.demandBilledAmount || 0), 0);
    const openSnags = snags.filter((s) => s.status !== 'Verified Closed').length;
    return { avgProgress, completedCount, totalBilled, openSnags };
  }, [milestones, snags]);

  const openCreateMilestone = () => {
    const firstPrj = projects[0];
    setEditingMilestone(null);
    setMsForm({
      projectId: firstPrj?._id || 'PRJ-MUM-01',
      projectName: firstPrj?.name || projectNames[0] || 'Skyline Elysium Towers',
      tower: firstPrj?.phases?.[0]?.towerName || 'Tower A',
      name: '',
      sequence: milestones.length + 1,
      targetDate: 'Nov 2026',
      status: 'In Progress',
      progress: 15,
      paymentPercentage: 10,
      architectCert: 'Pending Architect Inspection',
      reraFormNumber: 'Form-1 Architect Cert',
      currency: firstPrj?.country === 'AE' ? 'AED' : 'INR',
      notes: ''
    });
    setMilestoneModalOpen(true);
  };

  const openEditMilestone = (m: RealEstateMilestone) => {
    setEditingMilestone(m);
    setMsForm({
      projectId: m.projectId,
      projectName: m.projectName,
      tower: m.tower,
      name: m.name,
      sequence: m.sequence || 1,
      targetDate: m.targetDate,
      status: m.status,
      progress: m.progress,
      paymentPercentage: m.paymentPercentage,
      architectCert: m.architectCert,
      reraFormNumber: m.reraFormNumber || 'Form-1 Architect Cert',
      currency: m.currency,
      notes: m.notes || ''
    });
    setMilestoneModalOpen(true);
  };

  const handleSaveMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msForm.name.trim()) {
      showToast('Milestone stage title is required.', 'error');
      return;
    }
    try {
      setSavingMilestone(true);
      if (editingMilestone) {
        const res = await apiClient<{ success: boolean; milestone: RealEstateMilestone }>(
          `/api/real-estate/milestones/${editingMilestone._id}`,
          { method: 'PUT', body: JSON.stringify(msForm) }
        );
        if (res?.milestone) {
          setMilestones((prev) => prev.map((m) => (m._id === editingMilestone._id ? res.milestone : m)));
        }
        showToast(`Updated milestone "${msForm.name}".`);
      } else {
        const res = await apiClient<{ success: boolean; milestone: RealEstateMilestone }>(
          '/api/real-estate/milestones',
          { method: 'POST', body: JSON.stringify(msForm) }
        );
        if (res?.milestone) setMilestones((prev) => [...prev, res.milestone]);
        showToast(`Added milestone "${msForm.name}".`);
      }
      setMilestoneModalOpen(false);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to save milestone.'), 'error');
    } finally {
      setSavingMilestone(false);
    }
  };

  const openIssueDemandModal = (m: RealEstateMilestone) => {
    setDemandMilestone(m);
    setDemandForm({
      dueDays: 15,
      paymentPercentage: m.paymentPercentage || 10,
      buyerName: '',
      buyerPhone: '',
      unitNumber: '',
      agreementValue: 35000000
    });
  };

  const handleIssueDemand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!demandMilestone) return;
    try {
      setIssuingDemand(true);
      const res = await apiClient<{
        success: boolean;
        milestone: RealEstateMilestone;
        count: number;
        batchBilled: number;
        demands: { demandNumber: string; unitNumber: string; buyerName: string; totalDue: number; currency: string }[];
      }>(`/api/real-estate/milestones/${demandMilestone._id}/issue-demand`, {
        method: 'POST',
        body: JSON.stringify(demandForm)
      });
      if (res?.milestone) {
        setMilestones((prev) => prev.map((m) => (m._id === res.milestone._id ? res.milestone : m)));
      }
      showToast(
        `Issued ${res.count} Demand Notice${res.count === 1 ? '' : 's'} totaling ${formatCompactMoney(
          res.batchBilled,
          demandMilestone.currency
        )}!`
      );
      setDemandMilestone(null);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to issue demand notices for this milestone.'), 'error');
    } finally {
      setIssuingDemand(false);
    }
  };

  const handlePrintMilestoneSchedule = () => {
    const rowsHtml = filteredMilestones
      .map(
        (m) => `<tr>
          <td>#${escapeHtml(m.sequence)} ${escapeHtml(m.name)}</td>
          <td>${escapeHtml(m.projectName)} (${escapeHtml(m.tower)})</td>
          <td>${escapeHtml(m.targetDate)}</td>
          <td>${escapeHtml(m.status)} (${escapeHtml(m.progress)}%)</td>
          <td class="text-right">${escapeHtml(m.paymentPercentage)}%</td>
          <td class="text-right">${escapeHtml(formatMoney(m.demandBilledAmount || 0, m.currency))}</td>
        </tr>`
      )
      .join('');
    const ok = openPrintableHtml(
      'RERA Construction Milestone & Billing Statement',
      `<div class="doc-header">
        <div>
          <div class="doc-brand">THARO DEVELOPER OS · FORM-1 SCHEDULE</div>
          <div class="doc-sub">Certified Engineering Milestones &amp; Payment Calls</div>
        </div>
        <div class="doc-meta">
          <div>Generated: ${escapeHtml(new Date().toLocaleDateString())}</div>
          <div>Records: ${filteredMilestones.length} Slabs</div>
        </div>
      </div>
      <table>
        <thead>
          <tr><th>Stage</th><th>Project &amp; Tower</th><th>Target</th><th>Status</th><th class="text-right">Call %</th><th class="text-right">Demand Billed</th></tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>`
    );
    if (!ok) showToast('Popup blocked — allow popups to print Form-1 schedule.', 'info');
  };

  const openCreateSnag = () => {
    const firstPrj = projects[0];
    setEditingSnag(null);
    setSnagForm({
      projectId: firstPrj?._id || 'PRJ-MUM-01',
      projectName: firstPrj?.name || projectNames[0] || 'Skyline Elysium Towers',
      tower: firstPrj?.phases?.[0]?.towerName || 'Tower A',
      unitNumber: '',
      title: '',
      category: 'MEP',
      severity: 'Major',
      status: 'Open',
      assignedContractor: 'MEP Site Supervisor',
      notes: ''
    });
    setSnagModalOpen(true);
  };

  const openEditSnag = (s: RealEstateSnag) => {
    setEditingSnag(s);
    setSnagForm({
      projectId: s.projectId,
      projectName: s.projectName,
      tower: s.tower,
      unitNumber: s.unitNumber,
      title: s.title,
      category: s.category,
      severity: s.severity,
      status: s.status,
      assignedContractor: s.assignedContractor,
      notes: s.notes || ''
    });
    setSnagModalOpen(true);
  };

  const handleSaveSnag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!snagForm.title.trim() || !snagForm.unitNumber.trim() || !snagForm.assignedContractor.trim()) {
      showToast('Defect title, unit number, and contractor are required.', 'error');
      return;
    }
    try {
      setSavingSnag(true);
      if (editingSnag) {
        const res = await apiClient<{ success: boolean; snag: RealEstateSnag }>(
          `/api/real-estate/snags/${editingSnag._id}`,
          { method: 'PUT', body: JSON.stringify(snagForm) }
        );
        if (res?.snag) setSnags((prev) => prev.map((s) => (s._id === editingSnag._id ? res.snag : s)));
        showToast('Updated quality snag ticket.');
      } else {
        const res = await apiClient<{ success: boolean; snag: RealEstateSnag }>('/api/real-estate/snags', {
          method: 'POST',
          body: JSON.stringify(snagForm)
        });
        if (res?.snag) setSnags((prev) => [res.snag, ...prev]);
        showToast(`Logged snag for Unit ${snagForm.unitNumber}.`);
      }
      setSnagModalOpen(false);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to save snag ticket.'), 'error');
    } finally {
      setSavingSnag(false);
    }
  };

  const handleCycleSnagStatus = async (s: RealEstateSnag) => {
    const next: RealEstateSnag['status'] =
      s.status === 'Open' ? 'In Remediation' : s.status === 'In Remediation' ? 'Verified Closed' : 'Open';
    try {
      const res = await apiClient<{ success: boolean; snag: RealEstateSnag }>(`/api/real-estate/snags/${s._id}`, {
        method: 'PUT',
        body: JSON.stringify({ status: next })
      });
      if (res?.snag) setSnags((prev) => prev.map((item) => (item._id === s._id ? res.snag : item)));
      showToast(`Unit ${s.unitNumber} snag moved to "${next}".`);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to update snag status.'), 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    try {
      setDeleting(true);
      if (confirmDelete.kind === 'milestone') {
        await apiClient(`/api/real-estate/milestones/${confirmDelete.id}`, { method: 'DELETE' });
        setMilestones((prev) => prev.filter((m) => m._id !== confirmDelete.id));
        showToast('Milestone deleted.');
      } else {
        await apiClient(`/api/real-estate/snags/${confirmDelete.id}`, { method: 'DELETE' });
        setSnags((prev) => prev.filter((s) => s._id !== confirmDelete.id));
        showToast('Snag ticket deleted.');
      }
      setConfirmDelete(null);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Delete operation failed.'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleExport = () => {
    if (activeSection === 'milestones') {
      exportSafeCsv(
        'construction-milestones',
        ['Sequence', 'Project', 'Tower', 'Stage', 'Target Date', 'Status', 'Progress %', 'Payment Call %', 'Architect Cert', 'Demand Billed'],
        filteredMilestones.map((m) => [
          m.sequence,
          m.projectName,
          m.tower,
          m.name,
          m.targetDate,
          m.status,
          m.progress,
          m.paymentPercentage,
          m.architectCert,
          m.demandBilledAmount
        ])
      );
    } else {
      exportSafeCsv(
        'quality-snagging-list',
        ['Project', 'Tower', 'Unit', 'Defect', 'Category', 'Severity', 'Status', 'Assigned Contractor'],
        filteredSnags.map((s) => [s.projectName, s.tower, s.unitNumber, s.title, s.category, s.severity, s.status, s.assignedContractor])
      );
    }
    showToast('Exported safe CSV report.');
  };

  const msStatusBadge = (status: RealEstateMilestone['status']) => {
    switch (status) {
      case 'Completed':
        return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30';
      case 'In Progress':
        return 'bg-sky-500/15 text-sky-700 dark:text-sky-400 border-sky-500/30';
      case 'Delayed':
        return 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30';
      default:
        return 'bg-slate-500/15 text-slate-600 dark:text-zinc-400 border-slate-500/25';
    }
  };

  return (
    <div className="p-4 sm:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
            <HardHat className="w-6 h-6 text-emerald-500 shrink-0" />
            Construction, Engineering &amp; Handover Snagging
          </h1>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
            Form-1 Architect Certifications · Automated Demand Note Triggering · Pre-Possession Quality Audit
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className={RE_PILL_BAR}>
            <button
              type="button"
              onClick={() => {
                setActiveSection('milestones');
                setStatusFilter('all');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                activeSection === 'milestones' ? RE_PILL_ACTIVE : RE_PILL_IDLE
              }`}
            >
              Civil Milestones ({milestones.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveSection('snags');
                setStatusFilter('all');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                activeSection === 'snags' ? RE_PILL_ACTIVE : RE_PILL_IDLE
              }`}
            >
              Quality Snags ({snags.length})
            </button>
          </div>

          <button type="button" onClick={handleExport} className={RE_BTN_SECONDARY}>
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>

          {activeSection === 'milestones' ? (
            <>
              <button type="button" onClick={handlePrintMilestoneSchedule} className={RE_BTN_SECONDARY}>
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Form-1 Print
              </button>
              <button type="button" onClick={openCreateMilestone} className={RE_BTN_PRIMARY}>
                <Plus className="w-3.5 h-3.5" />
                Add Milestone
              </button>
            </>
          ) : (
            <button type="button" onClick={openCreateSnag} className={RE_BTN_PRIMARY}>
              <Plus className="w-3.5 h-3.5" />
              Log Snag Defect
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className={`${RE_CARD} p-4`}>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            Overall Structural Completion
          </p>
          <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1.5">{kpis.avgProgress}%</p>
          <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-white/[0.08] overflow-hidden mt-2">
            <div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: `${kpis.avgProgress}%` }} />
          </div>
        </div>

        <div className={`${RE_CARD} p-4`}>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            Certified Slabs Ready
          </p>
          <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1.5">
            {kpis.completedCount} / {milestones.length}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">RERA Form-1 signed milestones</p>
        </div>

        <div className={`${RE_CARD} p-4`}>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            Stage Demand Billed
          </p>
          <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1.5">
            {formatCompactMoney(kpis.totalBilled, 'INR')}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">Linked to 70% escrow vault</p>
        </div>

        <div className={`${RE_CARD} p-4`}>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            Active Handover Snags
          </p>
          <p className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-1.5">{kpis.openSnags}</p>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">Units held before key handover</p>
        </div>
      </div>

      {/* Filters */}
      <div className={`${RE_SURFACE} p-3.5 flex flex-col md:flex-row items-stretch md:items-center gap-3`}>
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              activeSection === 'milestones'
                ? 'Search slab stage, tower, architect cert...'
                : 'Search snag defect, unit number, contractor...'
            }
            className={`${RE_INPUT} pl-9`}
          />
        </div>

        <select
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className={`${RE_INPUT} md:w-52`}
        >
          <option value="all">All Projects</option>
          {projectNames.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>

        {activeSection === 'snags' && (
          <select
            value={snagCategoryFilter}
            onChange={(e) => setSnagCategoryFilter(e.target.value)}
            className={`${RE_INPUT} md:w-44`}
          >
            <option value="all">All Categories</option>
            <option value="MEP">MEP</option>
            <option value="Civil & Masonry">Civil &amp; Masonry</option>
            <option value="Painting & Finish">Painting &amp; Finish</option>
            <option value="Carpentry & Glazing">Carpentry &amp; Glazing</option>
            <option value="Waterproofing">Waterproofing</option>
            <option value="RERA Compliance">RERA Compliance</option>
          </select>
        )}

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className={`${RE_INPUT} md:w-44`}
        >
          <option value="all">All Statuses</option>
          {activeSection === 'milestones' ? (
            <>
              <option value="Scheduled">Scheduled</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
              <option value="Delayed">Delayed</option>
            </>
          ) : (
            <>
              <option value="Open">Open</option>
              <option value="In Remediation">In Remediation</option>
              <option value="Verified Closed">Verified Closed</option>
            </>
          )}
        </select>
      </div>

      {/* Main Content */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className={`${RE_CARD} p-5 h-24 animate-pulse`} />
          ))}
        </div>
      ) : activeSection === 'milestones' ? (
        filteredMilestones.length === 0 ? (
          <ReEmptyState
            icon={<Hammer className="w-5 h-5" />}
            title="No construction milestones found"
            description="Add RERA Form-1 slab milestones to track tower completion and issue buyer payment demands."
            action={
              <button type="button" onClick={openCreateMilestone} className={RE_BTN_PRIMARY}>
                <Plus className="w-3.5 h-3.5" /> Add First Milestone
              </button>
            }
          />
        ) : (
          <div className="space-y-3">
            {filteredMilestones.map((m) => (
              <div key={m._id} className={`${RE_CARD} p-4 sm:p-5 flex flex-col gap-3`}>
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/[0.06] text-[10px] font-bold text-slate-600 dark:text-zinc-300">
                        #{m.sequence} · {m.tower}
                      </span>
                      <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                        <Building2 className="w-3 h-3" /> {m.projectName}
                      </span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${msStatusBadge(m.status)}`}>
                        {m.status}
                      </span>
                    </div>
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white mt-1.5">
                      {m.name}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span>Target: <strong className="text-slate-700 dark:text-zinc-200">{m.targetDate}</strong></span>
                      <span>Call Due: <strong className="text-slate-700 dark:text-zinc-200">{m.paymentPercentage}%</strong></span>
                      <span>Cert: <strong className="text-slate-700 dark:text-zinc-200">{m.architectCert}</strong></span>
                      {m.demandIssuedCount > 0 && (
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          {m.demandIssuedCount} demand(s) · {formatCompactMoney(m.demandBilledAmount, m.currency)} billed
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openIssueDemandModal(m)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25 text-xs font-bold transition-colors cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Issue Demand
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditMilestone(m)}
                      className={RE_BTN_SECONDARY}
                      aria-label={`Edit ${m.name}`}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Update
                    </button>
                    <button
                      type="button"
                      onClick={(e) =>
                        setConfirmDelete({
                          kind: 'milestone',
                          id: m._id,
                          label: m.name,
                          anchorEl: e.currentTarget
                        })
                      }
                      aria-label={`Delete ${m.name}`}
                      className="p-2 rounded-xl border border-rose-200/80 dark:border-rose-500/25 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-semibold">
                    <span className="text-slate-500 dark:text-zinc-400">Physical Completion</span>
                    <span className="text-slate-900 dark:text-white font-bold">{m.progress}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-white/[0.06] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        m.status === 'Completed'
                          ? 'bg-emerald-500'
                          : m.status === 'Delayed'
                          ? 'bg-rose-500'
                          : 'bg-sky-500'
                      }`}
                      style={{ width: `${m.progress}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : filteredSnags.length === 0 ? (
        <ReEmptyState
          icon={<ClipboardCheck className="w-5 h-5" />}
          title="Zero active snag defects match filters"
          description="Log pre-possession inspection tickets for MEP, painting, glazing or waterproofing remediation."
          action={
            <button type="button" onClick={openCreateSnag} className={RE_BTN_PRIMARY}>
              <Plus className="w-3.5 h-3.5" /> Log Quality Snag
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredSnags.map((s) => (
            <div key={s._id} className={`${RE_CARD} p-4 flex flex-col justify-between gap-3`}>
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/[0.06] text-[10px] font-bold text-slate-700 dark:text-zinc-200">
                      Unit {s.unitNumber} · {s.tower}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        s.severity === 'Critical'
                          ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                          : s.severity === 'Major'
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                          : 'bg-slate-500/15 text-slate-600 dark:text-zinc-300'
                      }`}
                    >
                      {s.severity}
                    </span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      s.status === 'Verified Closed'
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                        : s.status === 'In Remediation'
                        ? 'bg-sky-500/15 text-sky-700 dark:text-sky-400 border-sky-500/30'
                        : 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30'
                    }`}
                  >
                    {s.status}
                  </span>
                </div>

                <h4 className="text-sm font-bold text-slate-900 dark:text-white mt-2">{s.title}</h4>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                  {s.projectName} · Category: <strong className="text-slate-700 dark:text-zinc-200">{s.category}</strong>
                </p>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 flex items-center gap-1">
                  <Wrench className="w-3 h-3" /> Assigned: {s.assignedContractor}
                </p>
                {s.notes && <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1.5 italic">{s.notes}</p>}
              </div>

              <div className="pt-2.5 border-t border-slate-100 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => handleCycleSnagStatus(s)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-[11px] font-bold transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {s.status === 'Open'
                    ? 'Start Remediation'
                    : s.status === 'In Remediation'
                    ? 'Verify & Close'
                    : 'Reopen'}
                </button>
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={() => openEditSnag(s)} className={RE_BTN_SECONDARY}>
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={(e) =>
                      setConfirmDelete({
                        kind: 'snag',
                        id: s._id,
                        label: `Unit ${s.unitNumber}: ${s.title}`,
                        anchorEl: e.currentTarget
                      })
                    }
                    className="p-2 rounded-xl border border-rose-200/80 dark:border-rose-500/25 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                    aria-label="Delete snag"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Milestone Create/Edit Modal */}
      <ReModal
        open={milestoneModalOpen}
        onClose={() => setMilestoneModalOpen(false)}
        title={editingMilestone ? 'Update Construction Milestone' : 'Add Construction Milestone'}
        subtitle="RERA Form-1 slab milestone linked to demand billing"
        footer={
          <>
            <button type="button" onClick={() => setMilestoneModalOpen(false)} className={RE_BTN_SECONDARY}>
              Cancel
            </button>
            <button type="submit" form="milestone-form" disabled={savingMilestone} className={RE_BTN_PRIMARY}>
              {savingMilestone ? 'Saving...' : editingMilestone ? 'Save Changes' : 'Create Milestone'}
            </button>
          </>
        }
      >
        <form id="milestone-form" onSubmit={handleSaveMilestone} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={RE_LABEL}>Project Name</label>
              <input
                type="text"
                list="dev-project-names"
                value={msForm.projectName}
                onChange={(e) => setMsForm({ ...msForm, projectName: e.target.value })}
                className={RE_INPUT}
                required
              />
              <datalist id="dev-project-names">
                {projectNames.map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
            </div>
            <div>
              <label className={RE_LABEL}>Tower / Wing</label>
              <input
                type="text"
                value={msForm.tower}
                onChange={(e) => setMsForm({ ...msForm, tower: e.target.value })}
                className={RE_INPUT}
                required
              />
            </div>
          </div>

          <div>
            <label className={RE_LABEL}>Milestone Stage Title</label>
            <input
              type="text"
              placeholder="e.g. 22nd Habitable Slab Casting & Curing"
              value={msForm.name}
              onChange={(e) => setMsForm({ ...msForm, name: e.target.value })}
              className={RE_INPUT}
              required
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className={RE_LABEL}>Sequence #</label>
              <input
                type="number"
                min={1}
                value={msForm.sequence}
                onChange={(e) => setMsForm({ ...msForm, sequence: Number(e.target.value) })}
                className={RE_INPUT}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Progress %</label>
              <input
                type="number"
                min={0}
                max={100}
                value={msForm.progress}
                onChange={(e) => setMsForm({ ...msForm, progress: Number(e.target.value) })}
                className={RE_INPUT}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Payment Call %</label>
              <input
                type="number"
                min={0}
                max={100}
                value={msForm.paymentPercentage}
                onChange={(e) => setMsForm({ ...msForm, paymentPercentage: Number(e.target.value) })}
                className={RE_INPUT}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Currency</label>
              <select
                value={msForm.currency}
                onChange={(e) => setMsForm({ ...msForm, currency: e.target.value as 'INR' | 'AED' })}
                className={RE_INPUT}
              >
                <option value="INR">INR (₹)</option>
                <option value="AED">AED</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={RE_LABEL}>Target Completion Date</label>
              <input
                type="text"
                placeholder="e.g. Dec 2026"
                value={msForm.targetDate}
                onChange={(e) => setMsForm({ ...msForm, targetDate: e.target.value })}
                className={RE_INPUT}
                required
              />
            </div>
            <div>
              <label className={RE_LABEL}>Stage Status</label>
              <select
                value={msForm.status}
                onChange={(e) => setMsForm({ ...msForm, status: e.target.value as RealEstateMilestone['status'] })}
                className={RE_INPUT}
              >
                <option value="Scheduled">Scheduled</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
                <option value="Delayed">Delayed</option>
              </select>
            </div>
          </div>

          <div>
            <label className={RE_LABEL}>Architect Certificate Reference</label>
            <input
              type="text"
              value={msForm.architectCert}
              onChange={(e) => setMsForm({ ...msForm, architectCert: e.target.value })}
              className={RE_INPUT}
            />
          </div>
        </form>
      </ReModal>

      {/* Issue Demand Modal */}
      <ReModal
        open={Boolean(demandMilestone)}
        onClose={() => setDemandMilestone(null)}
        title="Trigger Construction-Linked Demand Notices"
        subtitle={demandMilestone ? `${demandMilestone.projectName} · ${demandMilestone.name}` : undefined}
        footer={
          <>
            <button type="button" onClick={() => setDemandMilestone(null)} className={RE_BTN_SECONDARY}>
              Cancel
            </button>
            <button type="submit" form="issue-demand-form" disabled={issuingDemand} className={RE_BTN_PRIMARY}>
              {issuingDemand ? 'Issuing Demands...' : 'Issue Batch Demands'}
            </button>
          </>
        }
      >
        <form id="issue-demand-form" onSubmit={handleIssueDemand} className="space-y-3">
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-800 dark:text-emerald-300 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Automatically bills all Booked, Reserved, or Tokened allottees in <strong>{demandMilestone?.projectName}</strong> and credits the RERA 70/30 Escrow Ledger.
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={RE_LABEL}>Tranche Percentage (%)</label>
              <input
                type="number"
                min={1}
                max={100}
                value={demandForm.paymentPercentage}
                onChange={(e) => setDemandForm({ ...demandForm, paymentPercentage: Number(e.target.value) })}
                className={RE_INPUT}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Grace Window (Days)</label>
              <input
                type="number"
                min={1}
                max={90}
                value={demandForm.dueDays}
                onChange={(e) => setDemandForm({ ...demandForm, dueDays: Number(e.target.value) })}
                className={RE_INPUT}
              />
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200/80 dark:border-white/[0.08]">
            <p className="text-[11px] font-bold text-slate-600 dark:text-zinc-300 mb-2">
              Optional Direct Allottee Override (used if project has 0 booked units)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={RE_LABEL}>Buyer Name</label>
                <input
                  type="text"
                  placeholder="Optional fallback buyer"
                  value={demandForm.buyerName}
                  onChange={(e) => setDemandForm({ ...demandForm, buyerName: e.target.value })}
                  className={RE_INPUT}
                />
              </div>
              <div>
                <label className={RE_LABEL}>Unit Number</label>
                <input
                  type="text"
                  placeholder="e.g. A-2401"
                  value={demandForm.unitNumber}
                  onChange={(e) => setDemandForm({ ...demandForm, unitNumber: e.target.value })}
                  className={RE_INPUT}
                />
              </div>
            </div>
          </div>
        </form>
      </ReModal>

      {/* Snag Modal */}
      <ReModal
        open={snagModalOpen}
        onClose={() => setSnagModalOpen(false)}
        title={editingSnag ? 'Edit Quality Snag Ticket' : 'Log Pre-Possession Snag Defect'}
        subtitle="Track civil, MEP, or glazing rectification before handing over keys"
        footer={
          <>
            <button type="button" onClick={() => setSnagModalOpen(false)} className={RE_BTN_SECONDARY}>
              Cancel
            </button>
            <button type="submit" form="snag-form" disabled={savingSnag} className={RE_BTN_PRIMARY}>
              {savingSnag ? 'Saving...' : editingSnag ? 'Save Snag' : 'Log Snag Ticket'}
            </button>
          </>
        }
      >
        <form id="snag-form" onSubmit={handleSaveSnag} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className={RE_LABEL}>Project Name</label>
              <input
                type="text"
                list="dev-project-names"
                value={snagForm.projectName}
                onChange={(e) => setSnagForm({ ...snagForm, projectName: e.target.value })}
                className={RE_INPUT}
                required
              />
            </div>
            <div>
              <label className={RE_LABEL}>Unit No.</label>
              <input
                type="text"
                placeholder="A-1802"
                value={snagForm.unitNumber}
                onChange={(e) => setSnagForm({ ...snagForm, unitNumber: e.target.value })}
                className={RE_INPUT}
                required
              />
            </div>
          </div>

          <div>
            <label className={RE_LABEL}>Defect Description</label>
            <input
              type="text"
              placeholder="e.g. Master bath concealed mixer pressure drop / window silicon seal"
              value={snagForm.title}
              onChange={(e) => setSnagForm({ ...snagForm, title: e.target.value })}
              className={RE_INPUT}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={RE_LABEL}>Category</label>
              <select
                value={snagForm.category}
                onChange={(e) => setSnagForm({ ...snagForm, category: e.target.value as RealEstateSnag['category'] })}
                className={RE_INPUT}
              >
                <option value="MEP">MEP</option>
                <option value="Civil & Masonry">Civil &amp; Masonry</option>
                <option value="Painting & Finish">Painting &amp; Finish</option>
                <option value="Carpentry & Glazing">Carpentry &amp; Glazing</option>
                <option value="Waterproofing">Waterproofing</option>
                <option value="RERA Compliance">RERA Compliance</option>
              </select>
            </div>
            <div>
              <label className={RE_LABEL}>Severity</label>
              <select
                value={snagForm.severity}
                onChange={(e) => setSnagForm({ ...snagForm, severity: e.target.value as RealEstateSnag['severity'] })}
                className={RE_INPUT}
              >
                <option value="Critical">Critical</option>
                <option value="Major">Major</option>
                <option value="Minor">Minor</option>
              </select>
            </div>
            <div>
              <label className={RE_LABEL}>Status</label>
              <select
                value={snagForm.status}
                onChange={(e) => setSnagForm({ ...snagForm, status: e.target.value as RealEstateSnag['status'] })}
                className={RE_INPUT}
              >
                <option value="Open">Open</option>
                <option value="In Remediation">In Remediation</option>
                <option value="Verified Closed">Verified Closed</option>
              </select>
            </div>
          </div>

          <div>
            <label className={RE_LABEL}>Assigned Contractor / Engineer</label>
            <input
              type="text"
              value={snagForm.assignedContractor}
              onChange={(e) => setSnagForm({ ...snagForm, assignedContractor: e.target.value })}
              className={RE_INPUT}
              required
            />
          </div>

          <div>
            <label className={RE_LABEL}>Inspection Notes</label>
            <textarea
              rows={2}
              value={snagForm.notes}
              onChange={(e) => setSnagForm({ ...snagForm, notes: e.target.value })}
              className={RE_INPUT}
            />
          </div>
        </form>
      </ReModal>

      <ReConfirmDialog
        open={Boolean(confirmDelete)}
        title={`Delete ${confirmDelete?.kind === 'milestone' ? 'Milestone' : 'Snag Ticket'}`}
        description={`Are you sure you want to permanently remove "${confirmDelete?.label}"? This action cannot be undone.`}
        confirmLabel="Delete"
        destructive
        loading={deleting}
        anchorEl={confirmDelete?.anchorEl ?? null}
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmDelete(null)}
      />

      <ReToastBanner toast={toast} onClose={clearToast} />
    </div>
  );
}
