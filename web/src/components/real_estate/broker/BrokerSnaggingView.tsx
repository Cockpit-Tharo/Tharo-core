'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ListChecks,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Wrench,
  X
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import {
  RealEstateManagedAsset,
  RealEstateSnag
} from '@/types/realEstate';
import { SalonPagedForm, type SalonPagedFormBlock } from '@/components/salon/shared/SalonPagedForm';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import {
  ReConfirmDialog,
  ReEmptyState,
  ReToastBanner,
  useReToast
} from '../shared/RealEstatePrimitives';
import { extractErrorMessage } from '../shared/realEstateUtils';
import { BrokerPagedPanelHeader } from './BrokerExplorerPagedPanels';
import {
  BrokerToolbarBar,
  BrokerToolbarPrimaryButton,
  BrokerToolbarSearch
} from './BrokerFilterPrimitives';
import {
  BrokerIconButton,
  BrokerSplitInspector,
  CP_FIELD_CELL,
  CP_INPUT,
  CP_LABEL,
  CP_PRIMARY_BTN,
  CP_SECONDARY_BTN
} from './BrokerTahoePrimitives';

const SNAG_STATUS_OPTIONS = [
  'Reported',
  'Builder Assigned',
  'Fixed',
  'Verified'
] as const;

const SNAG_STATUS_BADGE: Record<string, string> = {
  Reported: 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25',
  Open: 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25',
  'Builder Assigned': 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25',
  'Assigned to Contractor':
    'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25',
  Fixed: 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25',
  'Rectified (Ready for Check)':
    'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25',
  Verified: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
  'Verified Closed':
    'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
};

const SEVERITY_BADGE: Record<string, string> = {
  Critical: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
  Major: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  Minor: 'bg-slate-500/12 text-slate-700 dark:text-zinc-300 border-slate-500/25'
};

// ── Snag Detail & Buyer Sign-Off Inspector ────────────────────────────────────

export const BrokerSnagDetailInspector: React.FC<{
  snag: RealEstateSnag;
  onClose: () => void;
  onUpdated: (snag: RealEstateSnag) => void;
  onDelete: (snag: RealEstateSnag, anchorEl: HTMLElement | null) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ snag, onClose, onUpdated, onDelete, showToast }) => {
  const [status, setStatus] = useState<string>(snag.status || 'Reported');
  const [severity, setSeverity] = useState<string>(snag.severity || 'Major');
  const [roomArea, setRoomArea] = useState(snag.roomArea || 'Living & Balcony');
  const [assignedContractor, setAssignedContractor] = useState(
    snag.assignedContractor || 'Developer Site Engineer'
  );
  const [photoUrl, setPhotoUrl] = useState(snag.photoUrl || '');
  const [notes, setNotes] = useState(snag.notes || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setStatus(snag.status || 'Reported');
    setSeverity(snag.severity || 'Major');
    setRoomArea(snag.roomArea || 'Living & Balcony');
    setAssignedContractor(snag.assignedContractor || 'Developer Site Engineer');
    setPhotoUrl(snag.photoUrl || '');
    setNotes(snag.notes || '');
  }, [snag]);

  const handleSave = async (buyerSignOff = false) => {
    try {
      setSaving(true);
      const res = await apiClient<{ success: boolean; snag: RealEstateSnag }>(
        `/api/real-estate/broker/operations/snags/${snag._id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: buyerSignOff ? 'Verified' : status,
            severity,
            roomArea: roomArea.trim() || undefined,
            assignedContractor: assignedContractor.trim() || undefined,
            photoUrl: photoUrl.trim() || undefined,
            notes: notes.trim() || undefined,
            buyerSignOff
          })
        }
      );
      if (res?.snag) {
        onUpdated(res.snag);
        showToast(
          buyerSignOff
            ? `Buyer signed off "${snag.title}" as Verified.`
            : `Updated snag "${snag.title}".`
        );
      }
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to update snag ticket.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
      <div className="px-4 pt-3.5 pb-2.5 flex items-start justify-between gap-2 shrink-0 border-b border-slate-200/70 dark:border-white/10">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-teal-700 dark:text-teal-300 tabular-nums">
            <span>Unit {snag.unitNumber}</span>
            <span>·</span>
            <span>{snag.projectName}</span>
          </div>
          <h3 className="text-[15px] font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug mt-0.5">
            {snag.title}
          </h3>
          <p className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
            {snag.category} · {roomArea}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close inspector"
          data-tahoe-tooltip="Close"
          className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 min-h-0 px-4 py-3 overflow-y-auto overscroll-contain space-y-3 text-xs">
        <div className="p-3 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 space-y-2.5">
          <div className="grid grid-cols-2 gap-2.5">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Rectification Status</label>
              <SalonSelect
                value={status}
                onValueChange={setStatus}
                className={CP_INPUT}
              >
                {SNAG_STATUS_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </SalonSelect>
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Severity</label>
              <SalonSelect
                value={severity}
                onValueChange={setSeverity}
                className={CP_INPUT}
              >
                <option value="Critical">Critical</option>
                <option value="Major">Major</option>
                <option value="Minor">Minor</option>
              </SalonSelect>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Room / Area</label>
              <SalonSelect
                value={roomArea}
                onValueChange={setRoomArea}
                className={CP_INPUT}
              >
                <option value="Living & Balcony">Living &amp; Balcony</option>
                <option value="Master Bedroom">Master Bedroom</option>
                <option value="Kitchen & Utility">Kitchen &amp; Utility</option>
                <option value="Bathrooms & Plumbing">Bathrooms &amp; Plumbing</option>
                <option value="Electrical & DB">Electrical &amp; DB</option>
              </SalonSelect>
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Assigned Contractor</label>
              <input
                type="text"
                value={assignedContractor}
                onChange={(e) => setAssignedContractor(e.target.value)}
                className={CP_INPUT}
              />
            </div>
          </div>

          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Evidence Photo URL (Optional)</label>
            <div className="flex items-center gap-2">
              <input
                type="url"
                value={photoUrl}
                onChange={(e) => setPhotoUrl(e.target.value)}
                placeholder="https://..."
                className={CP_INPUT}
              />
              {photoUrl && (
                <a
                  href={photoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] inline-flex items-center gap-1 text-slate-700 dark:text-zinc-200 shrink-0"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>View</span>
                </a>
              )}
            </div>
          </div>

          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Inspector Remarks</label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Grouting gap near balcony sliding door track"
              className={CP_INPUT}
            />
          </div>

          {snag.buyerSignedOffAt && (
            <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 flex items-center gap-2 tabular-nums">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>
                Buyer Signed Off on{' '}
                {new Date(snag.buyerSignedOffAt).toLocaleDateString('en-IN')}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="px-4 py-3 border-t border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={(e) => onDelete(snag, e.currentTarget)}
          className="h-8 px-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-semibold inline-flex items-center gap-1 hover:bg-rose-500/15 cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Delete</span>
        </button>

        <div className="flex items-center gap-2">
          {status !== 'Verified' && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave(true)}
              className={CP_SECONDARY_BTN}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Buyer Sign-Off</span>
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave(false)}
            className={CP_PRIMARY_BTN}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving' : 'Save Snag'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

// ── New Snag Form Inspector ───────────────────────────────────────────────────

export const BrokerSnagFormInspector: React.FC<{
  managedAssets?: RealEstateManagedAsset[];
  onClose: () => void;
  onSaved: () => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ managedAssets = [], onClose, onSaved, showToast }) => {
  const [selectedAssetId, setSelectedAssetId] = useState('');
  const [projectName, setProjectName] = useState('');
  const [unitNumber, setUnitNumber] = useState('');
  const [roomArea, setRoomArea] = useState('Living & Balcony');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Civil & Masonry');
  const [severity, setSeverity] = useState<'Critical' | 'Major' | 'Minor'>('Major');
  const [assignedContractor, setAssignedContractor] = useState('Developer Site Engineer');
  const [photoUrl, setPhotoUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!title.trim() || !unitNumber.trim()) {
      showToast('Issue description and unit number are required.', 'error');
      return;
    }
    try {
      setSaving(true);
      await apiClient('/api/real-estate/broker/operations/snags', {
        method: 'POST',
        body: JSON.stringify({
          managedAssetId: selectedAssetId || undefined,
          projectName: projectName.trim() || 'Mandated Handover Project',
          unitNumber: unitNumber.trim(),
          roomArea,
          title: title.trim(),
          category,
          severity,
          status: 'Reported',
          assignedContractor: assignedContractor.trim() || 'Developer Site Engineer',
          photoUrl: photoUrl.trim() || undefined,
          notes: notes.trim() || undefined
        })
      });
      showToast(`Logged snag for Unit ${unitNumber.trim()}.`);
      await onSaved();
      onClose();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to log snag ticket.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const blocks: SalonPagedFormBlock[] = [
    ...(managedAssets.length > 0
      ? [
          {
            id: 'snag-asset-pick',
            content: (
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Link Managed Asset (Optional)</label>
                <SalonSelect
                  value={selectedAssetId}
                  onValueChange={(id) => {
                    setSelectedAssetId(id);
                    const hit = managedAssets.find((a) => a._id === id);
                    if (hit) {
                      setProjectName(hit.propertyTitle);
                      setUnitNumber(hit.unitNumber);
                    }
                  }}
                  className={CP_INPUT}
                >
                  <option value="">Manual Property / Unit Entry</option>
                  {managedAssets.map((a) => (
                    <option key={a._id} value={a._id}>
                      {a.propertyTitle} ({a.unitNumber})
                    </option>
                  ))}
                </SalonSelect>
              </div>
            )
          }
        ]
      : []),
    {
      id: 'snag-location',
      content: (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className={`${CP_FIELD_CELL} sm:col-span-2`}>
            <label className={CP_LABEL}>Project / Building *</label>
            <input
              type="text"
              required
              data-field-label="Project Name"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="Prestige Falcon City"
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Unit / Flat No. *</label>
            <input
              type="text"
              required
              data-field-label="Unit Number"
              value={unitNumber}
              onChange={(e) => setUnitNumber(e.target.value)}
              placeholder="T2-1204"
              className={CP_INPUT}
            />
          </div>
        </div>
      )
    },
    {
      id: 'snag-issue',
      content: (
        <div className="space-y-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Snag Description *</label>
            <input
              type="text"
              required
              data-field-label="Snag Description"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Water seepage near master bedroom French window sill"
              className={CP_INPUT}
            />
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Room / Area</label>
              <SalonSelect value={roomArea} onValueChange={setRoomArea} className={CP_INPUT}>
                <option value="Living & Balcony">Living &amp; Balcony</option>
                <option value="Master Bedroom">Master Bedroom</option>
                <option value="Kitchen & Utility">Kitchen &amp; Utility</option>
                <option value="Bathrooms & Plumbing">Bathrooms &amp; Plumbing</option>
                <option value="Electrical & DB">Electrical &amp; DB</option>
              </SalonSelect>
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Category</label>
              <SalonSelect value={category} onValueChange={setCategory} className={CP_INPUT}>
                <option value="Civil & Masonry">Civil &amp; Masonry</option>
                <option value="Plumbing & Seepage">Plumbing &amp; Seepage</option>
                <option value="Electrical & AC">Electrical &amp; AC</option>
                <option value="Painting & Polishing">Painting &amp; Polishing</option>
                <option value="Carpentry & Windows">Carpentry &amp; Windows</option>
              </SalonSelect>
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Severity</label>
              <SalonSelect
                value={severity}
                onValueChange={(val) => setSeverity(val as typeof severity)}
                className={CP_INPUT}
              >
                <option value="Critical">Critical</option>
                <option value="Major">Major</option>
                <option value="Minor">Minor</option>
              </SalonSelect>
            </div>
          </div>
        </div>
      )
    },
    {
      id: 'snag-contractor',
      content: (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2.5">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Builder / Site Contractor</label>
              <input
                type="text"
                value={assignedContractor}
                onChange={(e) => setAssignedContractor(e.target.value)}
                className={CP_INPUT}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Photo URL (Optional)</label>
              <input
                type="url"
                value={photoUrl}
                onChange={(e) => setPhotoUrl(e.target.value)}
                placeholder="https://..."
                className={CP_INPUT}
              />
            </div>
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Walkthrough Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Flagged during RERA possession joint inspection"
              className={CP_INPUT}
            />
          </div>
        </div>
      )
    }
  ];

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      <BrokerPagedPanelHeader
        title="Log Handover Snag"
        subtitle="Capture defect room, severity & builder rectification ticket"
        onClose={onClose}
      />
      <SalonPagedForm
        blocks={blocks}
        resetKey="create-snag-ticket"
        onSubmit={handleSubmit}
        onCancel={onClose}
        submitLabel="Log Snag"
        submittingLabel="Saving"
        isSubmitting={saving}
        submitButtonClassName="bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white"
        footerClassName="!bg-transparent !border-t-0"
      />
    </div>
  );
};

// ── Snagging View (supports embedded mode inside BrokerRentalsView) ───────────

interface BrokerSnaggingViewProps {
  embedded?: boolean;
  snags?: RealEstateSnag[];
  managedAssets?: RealEstateManagedAsset[];
  loading?: boolean;
  selectedSnagId?: string | null;
  onInspectSnag?: (snag: RealEstateSnag) => void;
  onCreateSnag?: () => void;
  onRefresh?: () => void;
}

export const BrokerSnaggingView: React.FC<BrokerSnaggingViewProps> = ({
  embedded = false,
  snags: externalSnags,
  managedAssets = [],
  loading: externalLoading,
  selectedSnagId,
  onInspectSnag,
  onCreateSnag,
  onRefresh
}) => {
  const { toast, showToast, clearToast } = useReToast();
  const [localSnags, setLocalSnags] = useState<RealEstateSnag[]>([]);
  const [localLoading, setLocalLoading] = useState(!embedded);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLocalSnag, setSelectedLocalSnag] = useState<RealEstateSnag | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{
    snag: RealEstateSnag;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadLocalSnags = useCallback(async () => {
    if (embedded) return;
    try {
      setLocalLoading(true);
      const res = await apiClient<{ success: boolean; snags: RealEstateSnag[] }>(
        '/api/real-estate/broker/operations/snags'
      );
      if (res?.snags) setLocalSnags(res.snags);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to load handover snags.'), 'error');
    } finally {
      setLocalLoading(false);
    }
  }, [embedded, showToast]);

  useEffect(() => {
    if (!embedded) void loadLocalSnags();
  }, [embedded, loadLocalSnags]);

  useEffect(() => {
    if (embedded) return;
    const handleSync = () => {
      void loadLocalSnags();
    };
    window.addEventListener('tharo:broker_data_updated', handleSync);
    return () => window.removeEventListener('tharo:broker_data_updated', handleSync);
  }, [embedded, loadLocalSnags]);

  const activeSnags = useMemo(() => {
    const base = embedded ? externalSnags || [] : localSnags;
    if (embedded || !searchQuery.trim()) return base;
    const q = searchQuery.toLowerCase();
    return base.filter((s) =>
      `${s.title} ${s.projectName} ${s.unitNumber} ${s.roomArea || ''} ${s.assignedContractor || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [embedded, externalSnags, localSnags, searchQuery]);

  const isLoading = embedded ? Boolean(externalLoading) : localLoading;

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await apiClient(`/api/real-estate/broker/operations/snags/${deleteTarget.snag._id}`, {
        method: 'DELETE'
      });
      showToast('Deleted snag ticket.');
      setDeleteTarget(null);
      setSelectedLocalSnag(null);
      if (embedded && onRefresh) onRefresh();
      else void loadLocalSnags();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to delete snag ticket.'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const renderTable = () => {
    if (isLoading) {
      return (
        <div className="p-4 space-y-2.5">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-14 rounded-xl bg-slate-100/70 dark:bg-white/[0.04] animate-pulse"
            />
          ))}
        </div>
      );
    }

    if (activeSnags.length === 0) {
      return (
        <div className="flex-1 flex items-center justify-center p-6">
          <ReEmptyState
            icon={<Wrench className="w-5 h-5" />}
            title="Zero pending handover snags"
            description="Log walkthrough defects room-by-room before builder possession sign-off or tenant move-in."
            action={
              (embedded ? onCreateSnag : () => setCreateOpen(true)) ? (
                <button
                  type="button"
                  onClick={() => (embedded ? onCreateSnag?.() : setCreateOpen(true))}
                  className="h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
                >
                  + Log Handover Snag
                </button>
              ) : undefined
            }
          />
        </div>
      );
    }

    return (
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
        <table data-tahoe-grid-table="true" className="w-full text-xs border-collapse">
          <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#191b22]/95 backdrop-blur-md text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
            <tr>
              <th className="py-2.5 px-3 text-center">Issue &amp; Room</th>
              <th className="hidden @[560px]:table-cell py-2.5 px-3 text-center">
                Project &amp; Unit
              </th>
              <th className="hidden @[720px]:table-cell py-2.5 px-3 text-center">
                Contractor
              </th>
              <th className="hidden @[640px]:table-cell py-2.5 px-3 text-center">
                Severity
              </th>
              <th className="hidden @[480px]:table-cell py-2.5 px-3 text-center">
                Status
              </th>
              <th className="py-2.5 px-3 text-center">Actions</th>
            </tr>
          </thead>
          <tbody>
            {activeSnags.map((snag) => {
              const isSelected = embedded
                ? selectedSnagId === snag._id
                : selectedLocalSnag?._id === snag._id;

              return (
                <tr
                  key={snag._id}
                  onClick={() =>
                    embedded
                      ? onInspectSnag?.(snag)
                      : setSelectedLocalSnag(snag)
                  }
                  className={`cursor-pointer transition ${
                    isSelected
                      ? 'bg-teal-500/[0.08] dark:bg-teal-500/[0.12]'
                      : 'hover:bg-slate-50/80 dark:hover:bg-white/[0.04]'
                  }`}
                >
                  <td className="py-2.5 px-3 text-left align-middle">
                    <div className="font-semibold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                      {snag.title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                      {snag.roomArea || 'Walkthrough'} · {snag.category}
                    </div>
                    <div className="@[640px]:hidden mt-1 space-y-0.5 text-[11px] text-slate-600 dark:text-zinc-300">
                      <div className="@[560px]:hidden">
                        Unit: {snag.projectName} ({snag.unitNumber})
                      </div>
                      <div>
                        Severity: {snag.severity} · Status: {snag.status}
                      </div>
                    </div>
                  </td>

                  <td className="hidden @[560px]:table-cell py-2.5 px-3 text-center align-middle">
                    <div className="font-medium text-slate-900 dark:text-zinc-100 whitespace-normal break-words">
                      {snag.projectName}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                      Unit {snag.unitNumber}
                    </div>
                  </td>

                  <td className="hidden @[720px]:table-cell py-2.5 px-3 text-center align-middle">
                    <div className="text-slate-700 dark:text-zinc-300 whitespace-normal break-words">
                      {snag.assignedContractor || 'Site Engineer'}
                    </div>
                  </td>

                  <td className="hidden @[640px]:table-cell py-2.5 px-3 text-center align-middle">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                        SEVERITY_BADGE[snag.severity] || SEVERITY_BADGE.Minor
                      }`}
                    >
                      {snag.severity === 'Critical' && <AlertTriangle className="w-3 h-3" />}
                      <span>{snag.severity}</span>
                    </span>
                  </td>

                  <td className="hidden @[480px]:table-cell py-2.5 px-3 text-center align-middle">
                    <span
                      className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                        SNAG_STATUS_BADGE[snag.status] || SNAG_STATUS_BADGE.Reported
                      }`}
                    >
                      {snag.status}
                    </span>
                  </td>

                  <td
                    className="py-2.5 px-3 text-center align-middle"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="inline-flex flex-nowrap items-center justify-center gap-1">
                      <BrokerIconButton
                        label="Inspect & Actions"
                        onClick={() =>
                          embedded
                            ? onInspectSnag?.(snag)
                            : setSelectedLocalSnag(snag)
                        }
                      >
                        <ListChecks className="w-3.5 h-3.5" />
                      </BrokerIconButton>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  if (embedded) {
    return renderTable();
  }

  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden p-4 space-y-3 @container">
      <ReToastBanner toast={toast} onClose={clearToast} />
      <BrokerToolbarBar nowrap>
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <BrokerToolbarSearch
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search snag, room or unit"
          />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadLocalSnags()}
            aria-label="Refresh snags"
            className="h-8 w-8 rounded-xl border border-slate-200/80 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          <BrokerToolbarPrimaryButton
            icon={<Plus className="w-3.5 h-3.5" />}
            label="Log Snag"
            onClick={() => setCreateOpen(true)}
          />
        </div>
      </BrokerToolbarBar>

      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div className="flex-1 min-w-0 flex flex-col rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-[#14151a]/90 overflow-hidden">
          {renderTable()}
        </div>
        <BrokerSplitInspector
          isOpen={Boolean(selectedLocalSnag) || createOpen}
          panelKey={createOpen ? 'create-snag' : selectedLocalSnag?._id || 'closed'}
          onClose={() => {
            setCreateOpen(false);
            setSelectedLocalSnag(null);
          }}
          ariaLabel="Handover Snag Inspector"
          surface="slate"
          size="standard"
        >
          {createOpen ? (
            <BrokerSnagFormInspector
              managedAssets={managedAssets}
              onClose={() => setCreateOpen(false)}
              onSaved={() => void loadLocalSnags()}
              showToast={showToast}
            />
          ) : selectedLocalSnag ? (
            <BrokerSnagDetailInspector
              snag={selectedLocalSnag}
              onClose={() => setSelectedLocalSnag(null)}
              onUpdated={(updated) => {
                setLocalSnags((prev) => prev.map((s) => (s._id === updated._id ? updated : s)));
                setSelectedLocalSnag(updated);
              }}
              onDelete={(snag, anchorEl) => setDeleteTarget({ snag, anchorEl })}
              showToast={showToast}
            />
          ) : null}
        </BrokerSplitInspector>
      </div>

      <ReConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Snag Ticket?"
        description={deleteTarget ? `Delete "${deleteTarget.snag.title}"?` : ''}
        confirmLabel="Remove"
        destructive
        loading={deleting}
        anchorEl={deleteTarget?.anchorEl || null}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
