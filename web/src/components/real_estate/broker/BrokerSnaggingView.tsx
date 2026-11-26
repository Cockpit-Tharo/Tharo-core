'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Wrench,
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import type { RealEstateSnag } from '@/types/realEstate';
import { SalonPagedForm, type SalonPagedFormBlock } from '@/components/salon/shared/SalonPagedForm';
import { ReSelect } from '../shared/ReSelect';
import {
  ReConfirmDialog,
  ReEmptyState,
  ReToastBanner,
  useReToast,
} from '../shared/RealEstatePrimitives';
import { BrokerPagedPanelHeader } from './BrokerExplorerPagedPanels';
import {
  BrokerToolbarBar,
  BrokerToolbarPrimaryButton,
  BrokerToolbarSearch,
} from './BrokerFilterPrimitives';
import {
  BrokerIconButton,
  BrokerKpiCard,
  BrokerKpiStrip,
  BrokerSplitInspector,
  CP_FIELD_CELL,
  CP_INPUT,
  CP_LABEL,
  CP_SECONDARY_BTN,
} from './BrokerTahoePrimitives';

interface BrokerSnaggingViewProps {
  showKpiWidgets?: boolean;
  tabSwitcher?: React.ReactNode;
}

const DEFAULT_SNAG_FORM = {
  projectName: '',
  tower: 'Tower A',
  unitNumber: '',
  title: '',
  category: 'Civil & Masonry' as RealEstateSnag['category'],
  severity: 'Major' as RealEstateSnag['severity'],
  assignedContractor: '',
  reportedByName: 'CP Handover Team',
};

export const BrokerSnaggingView: React.FC<BrokerSnaggingViewProps> = ({
  showKpiWidgets = true,
  tabSwitcher,
}) => {
  const { toast, showToast, clearToast } = useReToast();
  const [snags, setSnags] = useState<RealEstateSnag[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [severityFilter, setSeverityFilter] = useState('all');

  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(DEFAULT_SNAG_FORM);

  const [deleteTarget, setDeleteTarget] = useState<{
    snag: RealEstateSnag;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchSnags = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (severityFilter !== 'all') params.set('severity', severityFilter);
      const res = await apiClient<{ success: boolean; snags: RealEstateSnag[] }>(
        `/api/real-estate/cp/snags?${params.toString()}`
      );
      setSnags(res?.snags || []);
    } catch {
      showToast('Failed to load handover snags.', 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, severityFilter, showToast]);

  useEffect(() => {
    void Promise.resolve().then(() => fetchSnags());
  }, [fetchSnags]);

  const counts = useMemo(() => {
    return {
      open: snags.filter((s) => s.status === 'Open').length,
      remediation: snags.filter((s) => s.status === 'In Remediation').length,
      closed: snags.filter((s) => s.status === 'Verified Closed').length,
      signedOff: snags.filter((s) => Boolean(s.buyerSignedOffAt)).length,
    };
  }, [snags]);

  const visibleSnags = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return snags;
    return snags.filter(
      (s) =>
        (s.projectName || '').toLowerCase().includes(q) ||
        (s.unitNumber || '').toLowerCase().includes(q) ||
        (s.title || '').toLowerCase().includes(q) ||
        (s.assignedContractor || '').toLowerCase().includes(q)
    );
  }, [snags, searchQuery]);

  const handleCreateSnag = async () => {
    if (!form.title.trim() || !form.unitNumber.trim()) {
      showToast('Snag description and unit number are required.', 'error');
      return;
    }
    try {
      setSaving(true);
      await apiClient('/api/real-estate/cp/snags', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      showToast(`Logged handover snag for ${form.unitNumber}.`);
      setCreateOpen(false);
      setForm(DEFAULT_SNAG_FORM);
      await fetchSnags();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to log snag.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePatchSnag = async (
    snagId: string,
    payload: { status?: RealEstateSnag['status']; buyerSignOff?: boolean }
  ) => {
    try {
      await apiClient(`/api/real-estate/cp/snags/${snagId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      showToast(payload.buyerSignOff ? 'Recorded buyer walkthrough sign-off.' : 'Updated snag status.');
      await fetchSnags();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update snag.', 'error');
    }
  };

  const handleDeleteSnag = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await apiClient(`/api/real-estate/cp/snags/${deleteTarget.snag._id}`, {
        method: 'DELETE',
      });
      showToast('Deleted snag record.');
      setDeleteTarget(null);
      await fetchSnags();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete snag.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const createBlocks: SalonPagedFormBlock[] = [
    {
      id: 'snag-location',
      content: (
        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Project Name</label>
            <input
              type="text"
              value={form.projectName}
              onChange={(e) => setForm((p) => ({ ...p, projectName: e.target.value }))}
              placeholder="Crestview Seafront"
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Unit Number *</label>
            <input
              type="text"
              required
              data-field-label="Unit Number"
              value={form.unitNumber}
              onChange={(e) => setForm((p) => ({ ...p, unitNumber: e.target.value }))}
              placeholder="A-1401"
              className={CP_INPUT}
            />
          </div>
        </div>
      ),
    },
    {
      id: 'snag-desc',
      content: (
        <div className={CP_FIELD_CELL}>
          <label className={CP_LABEL}>Snag Description *</label>
          <input
            type="text"
            required
            data-field-label="Snag Description"
            value={form.title}
            onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
            placeholder="Balcony slope or bathroom grouting touch-up"
            className={CP_INPUT}
          />
        </div>
      ),
    },
    {
      id: 'snag-meta',
      content: (
        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Category</label>
            <ReSelect
              value={form.category}
              onChange={(val) => setForm((p) => ({ ...p, category: val as RealEstateSnag['category'] }))}
              options={[
                { value: 'MEP', label: 'MEP' },
                { value: 'Civil & Masonry', label: 'Civil & Masonry' },
                { value: 'Painting & Finish', label: 'Painting & Finish' },
                { value: 'Carpentry & Glazing', label: 'Carpentry & Glazing' },
                { value: 'Waterproofing', label: 'Waterproofing' },
                { value: 'RERA Compliance', label: 'RERA Compliance' },
              ]}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Severity</label>
            <ReSelect
              value={form.severity}
              onChange={(val) => setForm((p) => ({ ...p, severity: val as RealEstateSnag['severity'] }))}
              options={[
                { value: 'Critical', label: 'Critical' },
                { value: 'Major', label: 'Major' },
                { value: 'Minor', label: 'Minor' },
              ]}
            />
          </div>
        </div>
      ),
    },
    {
      id: 'snag-contractor',
      content: (
        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Tower</label>
            <input
              type="text"
              value={form.tower}
              onChange={(e) => setForm((p) => ({ ...p, tower: e.target.value }))}
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Assigned Contractor</label>
            <input
              type="text"
              value={form.assignedContractor}
              onChange={(e) => setForm((p) => ({ ...p, assignedContractor: e.target.value }))}
              placeholder="AluGlass Crew"
              className={CP_INPUT}
            />
          </div>
        </div>
      ),
    },
  ];

  return (
    <div className="lg:flex-1 lg:h-full lg:min-h-0 lg:flex lg:flex-col lg:overflow-hidden">
      <ReToastBanner toast={toast} onClose={clearToast} />

      <BrokerKpiStrip visible={showKpiWidgets} columns={4}>
        <BrokerKpiCard
          label="Open Snags"
          value={counts.open}
          subtext="Awaiting contractor start"
          valueClassName="text-rose-600 dark:text-rose-400"
          onClick={() => setStatusFilter((prev) => (prev === 'Open' ? 'all' : 'Open'))}
          isActive={statusFilter === 'Open'}
        />
        <BrokerKpiCard
          label="In Remediation"
          value={counts.remediation}
          subtext="Active contractor fixes"
          valueClassName="text-amber-600 dark:text-amber-400"
          onClick={() =>
            setStatusFilter((prev) => (prev === 'In Remediation' ? 'all' : 'In Remediation'))
          }
          isActive={statusFilter === 'In Remediation'}
        />
        <BrokerKpiCard
          label="Verified Closed"
          value={counts.closed}
          subtext="Inspection passed"
          valueClassName="text-emerald-600 dark:text-emerald-400"
          onClick={() =>
            setStatusFilter((prev) => (prev === 'Verified Closed' ? 'all' : 'Verified Closed'))
          }
          isActive={statusFilter === 'Verified Closed'}
        />
        <BrokerKpiCard
          label="Buyer Signed Off"
          value={counts.signedOff}
          subtext="Handover walkthrough approved"
        />
      </BrokerKpiStrip>

      <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-hidden w-full min-w-0">
        <div className="flex-1 min-w-0 w-full @container space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden lg:gap-3">
          <BrokerToolbarBar nowrap className="shrink-0">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              {tabSwitcher}
              <BrokerToolbarSearch
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Search project, unit, snag or crew"
                surface="toolbar"
                enableSlashShortcut={false}
                className="flex-1 min-w-[140px] @[520px]:min-w-[180px] @[760px]:min-w-[210px] max-w-[320px]"
              />
            </div>

            <div className="flex items-center gap-2 shrink-0 ml-auto">
              <div className="hidden @[680px]:block w-36">
                <ReSelect
                  value={severityFilter}
                  onChange={setSeverityFilter}
                  options={[
                    { value: 'all', label: 'All Severities' },
                    { value: 'Critical', label: 'Critical' },
                    { value: 'Major', label: 'Major' },
                    { value: 'Minor', label: 'Minor' },
                  ]}
                />
              </div>
              <BrokerIconButton
                label="Refresh Snags"
                onClick={() => void fetchSnags()}
                disabled={loading}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </BrokerIconButton>
              {!createOpen && (
                <BrokerToolbarPrimaryButton
                  icon={<Plus className="w-3.5 h-3.5" />}
                  label="Log Snag"
                  mobileLabel="Add"
                  onClick={() => setCreateOpen(true)}
                />
              )}
            </div>
          </BrokerToolbarBar>

          <div className="flex-1 min-h-0 flex flex-col rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-[#14151a]/90 backdrop-blur-xl shadow-2xs overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200/70 dark:border-white/[0.06] bg-slate-50/55 dark:bg-white/[0.02] flex items-center justify-between gap-3 shrink-0">
              <span className="text-[13px] font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                Handover Walkthrough Snags
              </span>
              <span className="text-[11.5px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                {visibleSnags.length} {visibleSnags.length === 1 ? 'snag' : 'snags'}
              </span>
            </div>

            <div className="flex-1 min-h-0 p-4 overflow-y-auto @container">
              {visibleSnags.length === 0 ? (
                <ReEmptyState
                  icon={<Wrench className="w-5 h-5" />}
                  title="No handover snags logged"
                  description="Conduct unit walkthrough inspections before key handover and track contractor fixes to buyer sign-off."
                />
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/70 dark:bg-zinc-950/35">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200/70 dark:border-white/[0.08] text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                        <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                          Unit &amp; Issue
                        </th>
                        <th className="hidden @[600px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap">
                          Severity &amp; Trade
                        </th>
                        <th className="hidden @[760px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap">
                          Contractor
                        </th>
                        <th className="hidden @[440px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap">
                          Status
                        </th>
                        <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleSnags.map((snag) => (
                        <tr
                          key={snag._id}
                          className="border-b border-slate-200/50 dark:border-white/[0.05] last:border-b-0 hover:bg-slate-50/90 dark:hover:bg-white/[0.04] transition-colors"
                        >
                          <td className="py-2.5 px-3 text-left align-middle">
                            <div className="font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug tabular-nums">
                              {snag.projectName ? `${snag.projectName} · ` : ''}
                              {snag.unitNumber}
                            </div>
                            <div className="text-[11.5px] text-slate-600 dark:text-zinc-300 whitespace-normal break-words leading-snug">
                              {snag.title}
                            </div>
                            <div className="@[760px]:hidden mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
                              <span className="@[440px]:hidden">Status: {snag.status}</span>
                              <span className="@[600px]:hidden">
                                Severity: {snag.severity} · {snag.category}
                              </span>
                              {snag.assignedContractor && (
                                <span>Contractor: {snag.assignedContractor}</span>
                              )}
                            </div>
                          </td>
                          <td className="hidden @[600px]:table-cell py-2.5 px-3 text-center align-middle">
                            <div className="font-medium text-amber-700 dark:text-amber-300">
                              {snag.severity}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                              {snag.category}
                            </div>
                          </td>
                          <td className="hidden @[760px]:table-cell py-2.5 px-3 text-center align-middle text-slate-600 dark:text-zinc-300">
                            {snag.assignedContractor || '—'}
                          </td>
                          <td className="hidden @[440px]:table-cell py-2.5 px-3 text-center align-middle">
                            <div className="flex flex-wrap items-center justify-center gap-1">
                              <span className="px-2 py-0.5 rounded-md border border-slate-200/80 dark:border-white/10 text-[11.5px] font-medium text-slate-700 dark:text-zinc-200">
                                {snag.status}
                              </span>
                              {snag.buyerSignedOffAt && (
                                <span className="px-2 py-0.5 rounded-md border border-emerald-500/25 bg-emerald-500/10 text-[11.5px] font-medium text-emerald-700 dark:text-emerald-300">
                                  Signed Off
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-center align-middle">
                            <div className="inline-flex flex-nowrap items-center justify-center gap-1">
                              {snag.status === 'Open' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handlePatchSnag(snag._id, { status: 'In Remediation' })
                                  }
                                  data-tahoe-tooltip="Start Fix"
                                  aria-label="Start Fix"
                                  className={CP_SECONDARY_BTN}
                                >
                                  <ShieldAlert className="w-3.5 h-3.5 text-amber-500" />
                                  <span className="hidden @[920px]:inline">Start Fix</span>
                                </button>
                              )}
                              {snag.status !== 'Verified Closed' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handlePatchSnag(snag._id, { status: 'Verified Closed' })
                                  }
                                  data-tahoe-tooltip="Close Snag"
                                  aria-label="Close Snag"
                                  className={CP_SECONDARY_BTN}
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                  <span className="hidden @[920px]:inline">Close</span>
                                </button>
                              )}
                              {!snag.buyerSignedOffAt && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handlePatchSnag(snag._id, { buyerSignOff: true })
                                  }
                                  className={CP_SECONDARY_BTN}
                                >
                                  Sign-Off
                                </button>
                              )}
                              <BrokerIconButton
                                label={`Delete snag ${snag.title}`}
                                onClick={(e) =>
                                  setDeleteTarget({ snag, anchorEl: e.currentTarget })
                                }
                                className="text-slate-500 hover:text-rose-600 dark:text-zinc-400 dark:hover:text-rose-400"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </BrokerIconButton>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>

        <BrokerSplitInspector
          isOpen={createOpen}
          panelKey="create-snag"
          onClose={() => setCreateOpen(false)}
          ariaLabel="Log Handover Snag"
          surface="slate"
          size="standard"
        >
          <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
            <BrokerPagedPanelHeader
              title="Log Walkthrough Snag"
              subtitle="Assign contractor & track buyer handover sign-off"
              onClose={() => setCreateOpen(false)}
            />
            <SalonPagedForm
              blocks={createBlocks}
              resetKey="create-snag-form"
              onSubmit={handleCreateSnag}
              onCancel={() => setCreateOpen(false)}
              submitLabel="Save Snag"
              submittingLabel="Saving..."
              isSubmitting={saving}
              submitButtonClassName="bg-emerald-600 hover:bg-emerald-500 text-white"
              footerClassName="!bg-transparent !border-t-0"
            />
          </div>
        </BrokerSplitInspector>
      </div>

      <ReConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Snag Ticket"
        description={deleteTarget ? `Delete "${deleteTarget.snag.title}"?` : ''}
        confirmLabel="Delete"
        destructive
        loading={deleting}
        anchorEl={deleteTarget?.anchorEl || null}
        onConfirm={() => void handleDeleteSnag()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
