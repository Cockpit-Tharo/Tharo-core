'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Compass, X } from 'lucide-react';
import { apiClient } from '@/lib/api';
import {
  AreaMeasureUnit,
  DeveloperStaffMember,
  DirectoryCategory,
  NaStatus,
  ParkingType,
  RealEstateDirectory,
  RealEstateLead,
  RealEstateMandate,
  RealEstateProject,
  RealEstateProperty,
  RealEstateSettings,
  RealEstateUnit,
  UnitStatus,
} from '@/types/realEstate';
import { SalonDatePicker } from '@/components/salon/shared/SalonDatePicker';
import { SalonPagedForm, SalonPagedFormBlock } from '@/components/salon/shared/SalonPagedForm';
import { MediaAssetEditor } from '../shared/MediaAssetEditor';
import { ReSelect } from '../shared/ReSelect';
import { extractErrorMessage, formatCompactMoney } from '../shared/realEstateUtils';
import { CP_FIELD_CELL, CP_INPUT, CP_LABEL, CP_PRIMARY_BTN, CP_SECONDARY_BTN } from './BrokerTahoePrimitives';

const CATEGORY_OPTIONS: DirectoryCategory[] = ['Residential', 'Corporate', 'Agricultural'];

const RESIDENTIAL_UNIT_TYPES = ['1RK / Studio', '1BHK', '2BHK', '3BHK', '4BHK', 'Duplex', 'Triplex', 'Penthouse', 'Row House'] as const;
const CORPORATE_UNIT_TYPES = ['Office Suite', 'Bare-Shell Office', 'Warm-Shell Office', 'Retail Shop', 'Showroom', 'Warehouse'] as const;
const AGRO_UNIT_TYPES = ['Plot', 'Farm Plot', 'Agricultural Land', 'Orchard / Estate', 'Farmhouse Plot'] as const;

const RESIDENTIAL_PROP_TYPES = ['1RK / Studio', 'Apartment', 'Villa', 'Townhouse', 'Duplex', 'Triplex', 'Penthouse', 'Row House'] as const;
const CORPORATE_PROP_TYPES = ['Office', 'Bare-Shell Office', 'Warm-Shell Office', 'Retail', 'Showroom', 'Warehouse', 'Industrial'] as const;
const AGRO_PROP_TYPES = ['Plot', 'Agricultural Land', 'Farm Plot', 'Orchard / Estate', 'Farmhouse Plot'] as const;

interface PagedPanelHeaderProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
}

export const BrokerPagedPanelHeader: React.FC<PagedPanelHeaderProps> = ({
  title,
  subtitle,
  onClose,
}) => (
  <div className="px-4 pt-3.5 pb-2 flex items-start justify-between gap-2 shrink-0">
    <div className="min-w-0">
      <h3 className="text-[15px] md:text-sm font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
        {title}
      </h3>
      {subtitle && (
        <p className="text-xs md:text-[11.5px] text-slate-600 dark:text-zinc-400 whitespace-normal break-words leading-snug tabular-nums">
          {subtitle}
        </p>
      )}
    </div>
    <button
      type="button"
      onClick={onClose}
      aria-label="Close panel"
      className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
    >
      <X className="w-4 h-4" />
    </button>
  </div>
);

// ── 1. New Mandate Project (Paged) ────────────────────────────────────────────

export const BrokerMandateFormPanel: React.FC<{
  onClose: () => void;
  onSaved: () => Promise<void>;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ onClose, onSaved, showToast }) => {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    projectName: '',
    developerName: '',
    reraNumber: '',
    city: 'Mumbai',
    location: '',
    mandateType: 'Sole Selling' as RealEstateMandate['mandateType'],
    commissionSlabPct: '2.5',
    targetUnits: '24',
  });

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
      setSaving(true);
      await apiClient<{ success: boolean; mandate: RealEstateMandate }>(
        '/api/real-estate/cp/mandates',
        {
          method: 'POST',
          body: JSON.stringify({
            ...form,
            projectName: form.projectName.trim(),
            developerName: form.developerName.trim(),
            commissionSlabPct: Number(form.commissionSlabPct || 2.5),
            targetUnits: Number(form.targetUnits || 24),
          }),
        }
      );
      showToast(`Mandate folder created for ${form.projectName.trim()}.`);
      await onSaved();
      onClose();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to create mandate project.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const blocks: SalonPagedFormBlock[] = [
    {
      id: 'mnd-proj-name',
      content: (
        <div className={CP_FIELD_CELL}>
          <label className={CP_LABEL}>Project Name *</label>
          <input
            type="text"
            required
            data-field-label="Project Name"
            value={form.projectName}
            onChange={(e) => setForm((p) => ({ ...p, projectName: e.target.value }))}
            placeholder="e.g. Emerald Bay Residences"
            className={CP_INPUT}
          />
        </div>
      ),
    },
    {
      id: 'mnd-dev-name',
      content: (
        <div className={CP_FIELD_CELL}>
          <label className={CP_LABEL}>Developer / Client Name *</label>
          <input
            type="text"
            required
            data-field-label="Developer Name"
            value={form.developerName}
            onChange={(e) => setForm((p) => ({ ...p, developerName: e.target.value }))}
            placeholder="e.g. Keystone Infra LLP"
            className={CP_INPUT}
          />
        </div>
      ),
    },
    {
      id: 'mnd-scope',
      content: (
        <div className={CP_FIELD_CELL}>
          <label className={CP_LABEL}>Mandate Scope</label>
          <ReSelect
            value={form.mandateType}
            onChange={(val) =>
              setForm((p) => ({
                ...p,
                mandateType: val as RealEstateMandate['mandateType'],
              }))
            }
            options={[
              { value: 'Sole Selling', label: 'Sole Selling' },
              { value: 'Exclusive Post-OC', label: 'Exclusive Post-OC' },
              { value: 'Co-Mandate', label: 'Co-Mandate' },
              { value: 'Managed Leasing Desk', label: 'Managed Leasing Desk' },
            ]}
          />
        </div>
      ),
    },
    {
      id: 'mnd-metrics',
      content: (
        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Slab (%)</label>
            <input
              type="number"
              step="0.25"
              value={form.commissionSlabPct}
              onChange={(e) => setForm((p) => ({ ...p, commissionSlabPct: e.target.value }))}
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Target Units</label>
            <input
              type="number"
              min={1}
              value={form.targetUnits}
              onChange={(e) => setForm((p) => ({ ...p, targetUnits: e.target.value }))}
              className={CP_INPUT}
            />
          </div>
        </div>
      ),
    },
    {
      id: 'mnd-loc',
      content: (
        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>City</label>
            <input
              type="text"
              value={form.city}
              onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Location</label>
            <input
              type="text"
              value={form.location}
              onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))}
              placeholder="Worli / Indiranagar"
              className={CP_INPUT}
            />
          </div>
        </div>
      ),
    },
    {
      id: 'mnd-rera',
      content: (
        <div className={CP_FIELD_CELL}>
          <label className={CP_LABEL}>RERA Number</label>
          <input
            type="text"
            value={form.reraNumber}
            onChange={(e) => setForm((p) => ({ ...p, reraNumber: e.target.value }))}
            placeholder="e.g. MH-RERA-P51800012345"
            className={CP_INPUT}
          />
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      <BrokerPagedPanelHeader
        title="New Mandate"
        subtitle="Creates synced project & tower folders"
        onClose={onClose}
      />
      <SalonPagedForm
        blocks={blocks}
        resetKey="broker-mandate-panel"
        onSubmit={handleSubmit}
        onCancel={onClose}
        submitLabel="Create Mandate"
        submittingLabel="Creating..."
        isSubmitting={saving}
        submitButtonClassName="bg-emerald-600 hover:bg-emerald-500 text-white"
        footerClassName="!bg-transparent !border-t-0"
      />
    </div>
  );
};

// ── 2. Bulk Generate Units (Paged) ────────────────────────────────────────────

export const BrokerBulkUnitsFormPanel: React.FC<{
  mandate: RealEstateMandate;
  defaultTower?: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ mandate, defaultTower, onClose, onSaved, showToast }) => {
  const [saving, setSaving] = useState(false);
  const [tower, setTower] = useState(defaultTower || 'Tower A');
  const [startFloor, setStartFloor] = useState('1');
  const [endFloor, setEndFloor] = useState('5');
  const [unitsPerFloor, setUnitsPerFloor] = useState('4');
  const [unitType, setUnitType] = useState('3BHK');
  const [carpetAreaSqFt, setCarpetAreaSqFt] = useState('1320');
  const [baseRatePerSqFt, setBaseRatePerSqFt] = useState('19500');
  const [isOcReceived, setIsOcReceived] = useState(false);

  const previewCount = Math.max(
    0,
    (Math.max(Number(endFloor) || 0, Number(startFloor) || 0) - (Number(startFloor) || 0) + 1) *
      (Number(unitsPerFloor) || 0)
  );

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
      setSaving(true);
      const res = await apiClient<{ success: boolean; count: number }>(
        `/api/real-estate/cp/mandates/${mandate._id}/units/bulk-generate`,
        {
          method: 'POST',
          body: JSON.stringify({
            tower: tower.trim() || 'Tower A',
            startFloor: Number(startFloor),
            endFloor: Number(endFloor),
            unitsPerFloor: Number(unitsPerFloor),
            unitType,
            carpetAreaSqFt: Number(carpetAreaSqFt),
            baseRatePerSqFt: Number(baseRatePerSqFt),
            floorRisePerSqFt: 120,
            plcCharge: 350000,
            carParkingCost: 600000,
            isOcReceived,
          }),
        }
      );
      showToast(`Generated ${res.count} units inside ${mandate.projectName}.`);
      await onSaved();
      onClose();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Bulk unit generation failed.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const blocks: SalonPagedFormBlock[] = [
    {
      id: 'bulk-tower-type',
      content: (
        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Tower *</label>
            <input
              type="text"
              required
              data-field-label="Tower"
              value={tower}
              onChange={(e) => setTower(e.target.value)}
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Unit Type</label>
            <ReSelect
              value={unitType}
              onChange={setUnitType}
              options={[
                { value: '1BHK', label: '1BHK' },
                { value: '2BHK', label: '2BHK' },
                { value: '3BHK', label: '3BHK' },
                { value: '4BHK', label: '4BHK' },
                { value: 'Penthouse', label: 'Penthouse' },
                { value: 'Office Suite', label: 'Office Suite' },
              ]}
            />
          </div>
        </div>
      ),
    },
    {
      id: 'bulk-floors',
      content: (
        <div className="grid grid-cols-3 gap-2">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Start Floor</label>
            <input
              type="number"
              required
              min={0}
              value={startFloor}
              onChange={(e) => setStartFloor(e.target.value)}
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>End Floor</label>
            <input
              type="number"
              required
              min={0}
              value={endFloor}
              onChange={(e) => setEndFloor(e.target.value)}
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Units/Flr</label>
            <input
              type="number"
              required
              min={1}
              max={24}
              value={unitsPerFloor}
              onChange={(e) => setUnitsPerFloor(e.target.value)}
              className={CP_INPUT}
            />
          </div>
        </div>
      ),
    },
    {
      id: 'bulk-pricing',
      content: (
        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Carpet Sq.Ft</label>
            <input
              type="number"
              required
              min={100}
              value={carpetAreaSqFt}
              onChange={(e) => setCarpetAreaSqFt(e.target.value)}
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Base Rate / Sq.Ft</label>
            <input
              type="number"
              required
              min={100}
              value={baseRatePerSqFt}
              onChange={(e) => setBaseRatePerSqFt(e.target.value)}
              className={CP_INPUT}
            />
          </div>
        </div>
      ),
    },
    {
      id: 'bulk-oc',
      content: (
        <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-zinc-300 cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={isOcReceived}
            onChange={(e) => setIsOcReceived(e.target.checked)}
            className="rounded border-slate-300"
          />
          <span>OC Received (0% GST ready-to-move)</span>
        </label>
      ),
    },
  ];

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      <BrokerPagedPanelHeader
        title="Bulk Generate Units"
        subtitle={`${mandate.projectName} · ${previewCount} units planned`}
        onClose={onClose}
      />
      <SalonPagedForm
        blocks={blocks}
        resetKey={`bulk-${mandate._id}-${defaultTower || 'Tower A'}`}
        onSubmit={handleSubmit}
        onCancel={onClose}
        submitLabel={`Generate ${previewCount} Units`}
        submittingLabel="Generating..."
        isSubmitting={saving}
        submitButtonClassName="bg-emerald-600 hover:bg-emerald-500 text-white"
        footerClassName="!bg-transparent !border-t-0"
      />
    </div>
  );
};

// ── 3. Folder Create / Rename (Paged) ─────────────────────────────────────────

export const BrokerFolderFormPanel: React.FC<{
  parentId: string | null;
  defaultCategory: DirectoryCategory;
  editingFolder: RealEstateDirectory | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ parentId, defaultCategory, editingFolder, onClose, onSaved, showToast }) => {
  const [name, setName] = useState(editingFolder?.name || '');
  const [category, setCategory] = useState<DirectoryCategory>(
    editingFolder?.category || defaultCategory
  );
  const [description, setDescription] = useState(editingFolder?.description || '');
  const [isPublicHidden, setIsPublicHidden] = useState(Boolean(editingFolder?.isPublicHidden));
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
      setSaving(true);
      if (editingFolder) {
        await apiClient(`/api/real-estate/directories/${editingFolder._id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name: name.trim(),
            category,
            description: description.trim(),
            isPublicHidden,
          }),
        });
        showToast(`Updated folder "${name.trim()}"`);
      } else {
        await apiClient('/api/real-estate/directories', {
          method: 'POST',
          body: JSON.stringify({
            scope: 'broker',
            name: name.trim(),
            category,
            parentId,
            description: description.trim(),
            isPublicHidden,
            kind: 'folder',
          }),
        });
        showToast(`Created folder "${name.trim()}"`);
      }
      await onSaved();
      onClose();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to save folder'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const blocks: SalonPagedFormBlock[] = [
    {
      id: 'fld-name',
      content: (
        <div className={CP_FIELD_CELL}>
          <label className={CP_LABEL}>Folder Name *</label>
          <input
            type="text"
            required
            data-field-label="Folder Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Worli Sea-Facing Resale"
            className={CP_INPUT}
          />
        </div>
      ),
    },
    {
      id: 'fld-cat',
      content: (
        <div className={CP_FIELD_CELL}>
          <label className={CP_LABEL}>Category</label>
          <div className="grid grid-cols-3 gap-1.5">
            {CATEGORY_OPTIONS.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setCategory(opt)}
                className={`py-1.5 px-2 rounded-xl border text-[11.5px] font-medium cursor-pointer transition-colors ${
                  category === opt
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                    : 'border-slate-200/80 dark:border-white/10 bg-slate-50 dark:bg-zinc-900 text-slate-600 dark:text-zinc-300'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>
      ),
    },
    {
      id: 'fld-desc',
      content: (
        <div className={CP_FIELD_CELL}>
          <label className={CP_LABEL}>Description</label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional summary shown in folder showcase"
            className={`${CP_INPUT} resize-none`}
          />
        </div>
      ),
    },
    {
      id: 'fld-hidden',
      content: (
        <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={isPublicHidden}
            onChange={(e) => setIsPublicHidden(e.target.checked)}
            className="rounded border-slate-300"
          />
          <span>Hide folder from public showcase links</span>
        </label>
      ),
    },
  ];

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      <BrokerPagedPanelHeader
        title={editingFolder ? `Edit ${editingFolder.name}` : 'New Folder'}
        subtitle={editingFolder ? 'Folder settings' : 'Organize inventory or client shortlists'}
        onClose={onClose}
      />
      <SalonPagedForm
        blocks={blocks}
        resetKey={editingFolder?._id || 'new-folder'}
        onSubmit={handleSubmit}
        onCancel={onClose}
        submitLabel={editingFolder ? 'Save Changes' : 'Create Folder'}
        submittingLabel="Saving..."
        isSubmitting={saving}
        submitButtonClassName="bg-emerald-600 hover:bg-emerald-500 text-white"
        footerClassName="!bg-transparent !border-t-0"
      />
    </div>
  );
};

// ── 4. Unit Booking & Hold Lock (Paged) ───────────────────────────────────────

export const BrokerHoldStatusFormPanel: React.FC<{
  unit: RealEstateUnit;
  onClose: () => void;
  onUpdated: () => Promise<void>;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ unit, onClose, onUpdated, showToast }) => {
  const [status, setStatus] = useState<UnitStatus>(unit.status);
  const [buyerName, setBuyerName] = useState(unit.heldByBuyerName || '');
  const [agentName, setAgentName] = useState(unit.heldByAgentName || '');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
      setSaving(true);
      await apiClient(`/api/real-estate/inventory/${unit._id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          buyerName: buyerName.trim(),
          agentName: agentName.trim(),
        }),
      });
      showToast(`Unit ${unit.unitNumber} set to ${status}`);
      await onUpdated();
      onClose();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Status lock conflict'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const blocks: SalonPagedFormBlock[] = [
    {
      id: 'hold-status',
      content: (
        <div className={CP_FIELD_CELL}>
          <label className={CP_LABEL}>Unit Status</label>
          <ReSelect
            value={status}
            onChange={(val) => setStatus(val as UnitStatus)}
            options={[
              { value: 'Available', label: 'Available' },
              { value: 'Held', label: 'Held (60m Hold Lock)' },
              { value: 'Reserved', label: 'Reserved' },
              { value: 'Booked', label: 'Booked' },
              { value: 'Sold', label: 'Sold' },
            ]}
          />
        </div>
      ),
    },
    ...(status !== 'Available'
      ? [
          {
            id: 'hold-buyer',
            content: (
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Buyer Name</label>
                <input
                  type="text"
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  placeholder="Buyer full name"
                  className={CP_INPUT}
                />
              </div>
            ),
          },
          {
            id: 'hold-agent',
            content: (
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Closing Counselor / Agent</label>
                <input
                  type="text"
                  value={agentName}
                  onChange={(e) => setAgentName(e.target.value)}
                  placeholder="Counselor name"
                  className={CP_INPUT}
                />
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      <BrokerPagedPanelHeader
        title={`Unit ${unit.unitNumber} Lock`}
        subtitle={`${unit.projectName} · ${unit.tower}`}
        onClose={onClose}
      />
      <SalonPagedForm
        blocks={blocks}
        resetKey={`hold-${unit._id}`}
        onSubmit={handleSubmit}
        onCancel={onClose}
        submitLabel="Update Lock"
        submittingLabel="Updating..."
        isSubmitting={saving}
        submitButtonClassName="bg-emerald-600 hover:bg-emerald-500 text-white"
        footerClassName="!bg-transparent !border-t-0"
      />
    </div>
  );
};

// ── 5. Move Selected Items (Paged) ────────────────────────────────────────────

export const BrokerMoveItemsPanel: React.FC<{
  directories: RealEstateDirectory[];
  selectedFolderIds: string[];
  selectedUnitIds: string[];
  selectedPropertyIds: string[];
  onClose: () => void;
  onMoved: () => Promise<void>;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({
  directories,
  selectedFolderIds,
  selectedUnitIds,
  selectedPropertyIds,
  onClose,
  onMoved,
  showToast,
}) => {
  const [targetFolderId, setTargetFolderId] = useState<string>('__root__');
  const [moving, setMoving] = useState(false);

  const options = useMemo(() => {
    const dirById = new Map<string, RealEstateDirectory>();
    const byParent = new Map<string, RealEstateDirectory[]>();
    for (const d of directories) {
      dirById.set(d._id, d);
      const pKey = d.parentId ? String(d.parentId) : '__root__';
      const arr = byParent.get(pKey) || [];
      arr.push(d);
      byParent.set(pKey, arr);
    }

    const excludeSet = new Set(selectedFolderIds);
    const queue = [...selectedFolderIds];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      for (const child of byParent.get(curr) || []) {
        if (!excludeSet.has(child._id)) {
          excludeSet.add(child._id);
          queue.push(child._id);
        }
      }
    }

    const formatPath = (dir: RealEstateDirectory): string => {
      const chain: string[] = [dir.name];
      let cursor = dir.parentId ? dirById.get(String(dir.parentId)) : undefined;
      const seen = new Set<string>([dir._id]);
      while (cursor && !seen.has(cursor._id)) {
        seen.add(cursor._id);
        chain.unshift(cursor.name);
        cursor = cursor.parentId ? dirById.get(String(cursor.parentId)) : undefined;
      }
      return dir.kind === 'collection'
        ? `${chain.join(' / ')} · Shortlist (${dir.category})`
        : `${chain.join(' / ')} (${dir.category})`;
    };

    return [
      { value: '__root__', label: 'Top Level (All Properties / Root)' },
      ...directories
        .filter((d) => !excludeSet.has(d._id) && !(selectedFolderIds.length > 0 && d.kind === 'collection'))
        .map((d) => ({ value: d._id, label: formatPath(d) })),
    ];
  }, [directories, selectedFolderIds]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
      setMoving(true);
      await apiClient('/api/real-estate/directories/move', {
        method: 'PATCH',
        body: JSON.stringify({
          folderIds: selectedFolderIds,
          unitIds: selectedUnitIds,
          propertyIds: selectedPropertyIds,
          targetFolderId: targetFolderId === '__root__' ? null : targetFolderId,
        }),
      });
      showToast('Moved selection');
      await onMoved();
      onClose();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Move rejected'), 'error');
    } finally {
      setMoving(false);
    }
  };

  const totalCount =
    selectedFolderIds.length + selectedUnitIds.length + selectedPropertyIds.length;

  const blocks: SalonPagedFormBlock[] = [
    {
      id: 'move-target',
      content: (
        <div className={CP_FIELD_CELL}>
          <label className={CP_LABEL}>Destination Folder</label>
          <ReSelect value={targetFolderId} onChange={setTargetFolderId} options={options} searchable />
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      <BrokerPagedPanelHeader
        title="Move to Folder"
        subtitle={`${totalCount} item${totalCount === 1 ? '' : 's'} selected`}
        onClose={onClose}
      />
      <SalonPagedForm
        blocks={blocks}
        resetKey={`move-${selectedFolderIds.join(',')}-${selectedUnitIds.join(',')}-${selectedPropertyIds.join(',')}`}
        onSubmit={handleSubmit}
        onCancel={onClose}
        submitLabel="Move Here"
        submittingLabel="Moving..."
        isSubmitting={moving}
        submitButtonClassName="bg-emerald-600 hover:bg-emerald-500 text-white"
        footerClassName="!bg-transparent !border-t-0"
      />
    </div>
  );
};

// ── 6. Add / Edit Unit or Property (Auto-Paged Right Drawer Form) ─────────────

export const BrokerItemFormPanel: React.FC<{
  itemKind: 'unit' | 'property';
  activeCategory: DirectoryCategory;
  activeFolder: RealEstateDirectory | null;
  projects: RealEstateProject[];
  directories: RealEstateDirectory[];
  reSettings: RealEstateSettings | null;
  editingUnit: RealEstateUnit | null;
  editingProperty: RealEstateProperty | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({
  itemKind,
  activeCategory,
  activeFolder,
  projects,
  directories,
  reSettings,
  editingUnit,
  editingProperty,
  onClose,
  onSaved,
  showToast,
}) => {
  const router = useRouter();
  const isUnitMode = Boolean(editingUnit) || (!editingProperty && itemKind === 'unit');

  const initialProjMatch = editingUnit
    ? projects.find((p) => p._id === editingUnit.projectId || p.projectCode === editingUnit.projectId)
    : activeFolder?.projectId || activeFolder?.projectCode
      ? projects.find(
          (p) => p._id === activeFolder.projectId || p.projectCode === activeFolder.projectCode
        )
      : projects[0];

  const initialCategory: DirectoryCategory = editingUnit
    ? (editingUnit.areaUnit && editingUnit.areaUnit !== 'Sq.Ft') || editingUnit.surveyNumber
      ? 'Agricultural'
      : editingUnit.camPerSqFt
        ? 'Corporate'
        : activeCategory
    : editingProperty?.category || activeCategory;

  const [category, setCategory] = useState<DirectoryCategory>(initialCategory);
  const [projectId, setProjectId] = useState(
    initialProjMatch?._id || editingUnit?.projectId || projects[0]?._id || ''
  );
  const [unitNumber, setUnitNumber] = useState(editingUnit?.unitNumber || '');
  const [tower, setTower] = useState(
    editingUnit?.tower || (activeFolder?.kind === 'tower' ? activeFolder.name : 'Tower A')
  );
  const [floor, setFloor] = useState(editingUnit?.floor ?? 12);
  const [unitType, setUnitType] = useState<string>(
    editingUnit?.unitType ||
      (initialCategory === 'Corporate'
        ? 'Office Suite'
        : initialCategory === 'Agricultural'
          ? 'Agricultural Land'
          : '3BHK')
  );
  const [facing, setFacing] = useState<RealEstateUnit['facing']>(editingUnit?.facing || 'East');
  const [baseRatePerSqFt, setBaseRatePerSqFt] = useState(editingUnit?.baseRatePerSqFt ?? 18500);
  const [floorRisePerSqFt, setFloorRisePerSqFt] = useState(editingUnit?.floorRisePerSqFt ?? 150);
  const [plcCharge, setPlcCharge] = useState(editingUnit?.plcCharge ?? 350000);
  const [carParkingCost, setCarParkingCost] = useState(editingUnit?.carParkingCost ?? 600000);

  // Property fields
  const [propTitle, setPropTitle] = useState(editingProperty?.title || '');
  const [propCity, setPropCity] = useState(editingProperty?.city || 'Mumbai');
  const [propCommunity, setPropCommunity] = useState(editingProperty?.community || '');
  const [propAddress, setPropAddress] = useState(editingProperty?.address || '');
  const [propType, setPropType] = useState<string>(
    editingProperty?.propertyType ||
      (initialCategory === 'Corporate'
        ? 'Office'
        : initialCategory === 'Agricultural'
          ? 'Agricultural Land'
          : 'Apartment')
  );
  const [propListingType, setPropListingType] = useState<'Sale' | 'Rent' | 'Off-Plan'>(
    editingProperty?.listingType || 'Sale'
  );
  const [propCategory, setPropCategory] = useState<
    'Primary Developer' | 'Resale Direct' | 'Rental' | 'Co-Broking Network'
  >(editingProperty?.inventoryCategory || 'Resale Direct');
  const [propPrice, setPropPrice] = useState(editingProperty?.price ?? 32500000);
  const [propBedrooms, setPropBedrooms] = useState(editingProperty?.bedrooms ?? 3);

  // Adaptive metrics
  const [carpetAreaSqFt, setCarpetAreaSqFt] = useState(
    editingUnit?.carpetAreaSqFt || editingProperty?.carpetAreaSqFt || editingProperty?.builtUpAreaSqFt || 1350
  );
  const [areaUnit, setAreaUnit] = useState<AreaMeasureUnit>(
    editingUnit?.areaUnit ||
      editingProperty?.areaUnit ||
      (initialCategory === 'Agricultural' ? 'Acres' : 'Sq.Ft')
  );
  const [landAreaValue, setLandAreaValue] = useState(
    editingUnit?.landAreaValue || editingProperty?.landAreaValue || 2
  );
  const [surveyNumber, setSurveyNumber] = useState(
    editingUnit?.surveyNumber || editingProperty?.surveyNumber || ''
  );
  const [naStatus, setNaStatus] = useState<NaStatus>(
    editingUnit?.naStatus || editingProperty?.naStatus || 'Agricultural'
  );
  const [camPerSqFt, setCamPerSqFt] = useState(
    editingUnit?.camPerSqFt || editingProperty?.camPerSqFt || 18
  );
  const [monthlyLeaseRent, setMonthlyLeaseRent] = useState(editingUnit?.monthlyLeaseRent || 185000);
  const [parkingType, setParkingType] = useState<ParkingType>(
    editingUnit?.parkingType || editingProperty?.parkingType || 'Stilt'
  );
  const [parkingSlotsCount, setParkingSlotsCount] = useState(
    editingUnit?.parkingSlotsCount ?? editingProperty?.parkingSlotsCount ?? 1
  );
  const [circleRatePerSqFt, setCircleRatePerSqFt] = useState(
    editingUnit?.circleRatePerSqFt ||
      editingProperty?.circleRatePerSqFt ||
      reSettings?.taxProfile?.defaultCircleRatePerSqFt ||
      0
  );
  const [isOcReceived, setIsOcReceived] = useState(
    Boolean(editingUnit?.isOcReceived ?? editingProperty?.isOcReceived)
  );
  const [isPublicHidden, setIsPublicHidden] = useState(
    Boolean(editingUnit?.isPublicHidden ?? editingProperty?.isPublicHidden)
  );

  // Media + Vastu
  const [itemPhotos, setItemPhotos] = useState<string[]>(
    editingUnit
      ? [editingUnit.assets?.heroImage || '', ...(editingUnit.assets?.galleryImages || [])].filter(
          Boolean
        )
      : editingProperty?.images || []
  );
  const [floorPlanUrl, setFloorPlanUrl] = useState(
    editingUnit?.assets?.floorPlanUrl || editingProperty?.floorPlanUrl || ''
  );
  const [virtualTour360Url, setVirtualTour360Url] = useState(
    editingUnit?.assets?.virtualTourUrl || editingProperty?.virtualTour360Url || ''
  );
  const [clearVastu, setClearVastu] = useState(false);
  const [vastuShowOnPublic, setVastuShowOnPublic] = useState(
    Boolean((editingUnit?.vastu ?? editingProperty?.vastu)?.showOnPublic ?? true)
  );
  const [saving, setSaving] = useState(false);
  const [launchingVastu, setLaunchingVastu] = useState(false);

  const persistItem = async (): Promise<{ savedId: string; toastMessage: string } | null> => {
    if (isUnitMode) {
      const matchedProj = projects.find((p) => p._id === projectId || p.projectCode === projectId);
      if (!matchedProj) {
        showToast('Create a Mandate Project first before adding units', 'error');
        return null;
      }

      const effectiveSqFt =
        category === 'Agricultural' && areaUnit !== 'Sq.Ft'
          ? Math.round(
              landAreaValue *
                (areaUnit === 'Acres' ? 43560 : areaUnit === 'Guntha' ? 1089 : 107639)
            )
          : carpetAreaSqFt;

      const agreementValue =
        category === 'Agricultural' && areaUnit !== 'Sq.Ft'
          ? Math.max(500000, Math.round(landAreaValue * baseRatePerSqFt * 1000))
          : Math.max(
              500000,
              Math.round(
                carpetAreaSqFt * (baseRatePerSqFt + floor * floorRisePerSqFt) + plcCharge + carParkingCost
              )
            );

      const resolvedTower = tower.trim() || 'Wing A';
      let resolvedFolderId: string | null | undefined = editingUnit?.folderId;
      if (!editingUnit) {
        if (activeFolder && activeFolder.kind !== 'collection') {
          const towerSub = directories.find(
            (d) =>
              d.parentId === activeFolder._id &&
              d.name.trim().toLowerCase() === resolvedTower.toLowerCase()
          );
          resolvedFolderId = towerSub ? towerSub._id : activeFolder._id;
        } else {
          const rootDir = directories.find(
            (d) =>
              d.kind === 'project_root' &&
              (d.projectId === matchedProj._id || d.projectCode === matchedProj.projectCode)
          );
          if (rootDir) {
            const towerDir = directories.find(
              (d) =>
                d.parentId === rootDir._id &&
                d.name.trim().toLowerCase() === resolvedTower.toLowerCase()
            );
            resolvedFolderId = towerDir ? towerDir._id : rootDir._id;
          }
        }
      }

      const payload: Record<string, unknown> = {
        vertical: 'broker_os',
        projectId: matchedProj._id,
        projectName: matchedProj.name,
        projectSlug: matchedProj.slug,
        folderId: resolvedFolderId ?? null,
        unitNumber: unitNumber.trim(),
        tower: resolvedTower,
        floor,
        unitType,
        facing,
        carpetAreaSqFt: effectiveSqFt,
        superBuiltUpSqFt: Math.round(effectiveSqFt * (category === 'Agricultural' ? 1 : 1.3)),
        baseRatePerSqFt,
        floorRisePerSqFt,
        plcCharge,
        carParkingCost,
        parkingType,
        parkingSlotsCount,
        circleRatePerSqFt,
        isOcReceived,
        totalAgreementValue: agreementValue,
        currency: editingUnit?.currency || (matchedProj.country === 'AE' ? 'AED' : 'INR'),
        areaUnit,
        landAreaValue: category === 'Agricultural' ? landAreaValue : undefined,
        surveyNumber: category === 'Agricultural' ? surveyNumber.trim() : undefined,
        naStatus: category === 'Agricultural' ? naStatus : undefined,
        camPerSqFt: category === 'Corporate' ? camPerSqFt : undefined,
        monthlyLeaseRent: category === 'Corporate' ? monthlyLeaseRent : undefined,
        isPublicHidden,
        assets: {
          heroImage: itemPhotos[0] || '',
          galleryImages: itemPhotos.length > 1 ? itemPhotos.slice(1) : [],
          floorPlanUrl: floorPlanUrl.trim(),
          interiorRenders: editingUnit?.assets?.interiorRenders || [],
          virtualTourUrl: virtualTour360Url.trim() || undefined,
          architecturalSpecs: editingUnit?.assets?.architecturalSpecs || [],
        },
      };

      const hasExistingVastu = Boolean(
        editingUnit?.vastu && typeof editingUnit.vastu.complianceScore === 'number'
      );
      if (editingUnit) {
        if (clearVastu && hasExistingVastu) payload.vastu = null;
        else if (hasExistingVastu) payload.vastuShowOnPublic = vastuShowOnPublic;
        await apiClient(`/api/real-estate/inventory/${editingUnit._id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        return { savedId: editingUnit._id, toastMessage: `Updated Unit ${unitNumber.trim()}` };
      }
      const created = await apiClient<{ success: boolean; unit?: RealEstateUnit }>(
        '/api/real-estate/inventory',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      const createdId = created?.unit?._id || '';
      if (activeFolder?.kind === 'collection' && createdId) {
        await apiClient(`/api/real-estate/directories/${activeFolder._id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            linkedUnitIds: Array.from(new Set([...(activeFolder.linkedUnitIds || []), createdId])),
          }),
        });
      }
      return { savedId: createdId, toastMessage: `Added Unit ${unitNumber.trim()}` };
    }

    const sqFtFromAgro =
      category === 'Agricultural' && areaUnit !== 'Sq.Ft'
        ? Math.round(
            landAreaValue * (areaUnit === 'Acres' ? 43560 : areaUnit === 'Guntha' ? 1089 : 107639)
          )
        : carpetAreaSqFt;
    const resolvedPropFolderId = editingProperty
      ? editingProperty.folderId
      : activeFolder && activeFolder.kind !== 'collection'
        ? activeFolder._id
        : null;
    const hasExistingPropVastu = Boolean(
      editingProperty?.vastu && typeof editingProperty.vastu.complianceScore === 'number'
    );
    const payload: Record<string, unknown> = {
      title: propTitle.trim(),
      propertyCode:
        editingProperty?.propertyCode || `PROP-${Math.floor(1000 + Math.random() * 8999)}`,
      folderId: resolvedPropFolderId,
      category,
      country: editingProperty?.country === 'AE' ? 'AE' : 'IN',
      city: propCity.trim() || 'Mumbai',
      community: propCommunity.trim(),
      address: propAddress.trim() || `${propCommunity.trim()}, ${propCity.trim() || 'Mumbai'}`,
      propertyType: propType,
      listingType: propListingType,
      inventoryCategory: propCategory,
      bedrooms: category === 'Residential' ? propBedrooms : 0,
      bathrooms: category === 'Residential' ? Math.max(1, propBedrooms) : 1,
      builtUpAreaSqFt: Math.max(100, sqFtFromAgro),
      carpetAreaSqFt: Math.max(100, sqFtFromAgro),
      price: Math.max(10000, propPrice),
      pricePerSqFt: Math.round(propPrice / Math.max(1, sqFtFromAgro)),
      currency: editingProperty?.currency || (editingProperty?.country === 'AE' ? 'AED' : 'INR'),
      parkingType,
      parkingSlotsCount,
      circleRatePerSqFt,
      isOcReceived,
      areaUnit,
      landAreaValue: category === 'Agricultural' ? landAreaValue : undefined,
      surveyNumber: category === 'Agricultural' ? surveyNumber.trim() : undefined,
      naStatus: category === 'Agricultural' ? naStatus : undefined,
      camPerSqFt: category === 'Corporate' ? camPerSqFt : undefined,
      images: itemPhotos,
      floorPlanUrl: floorPlanUrl.trim() || undefined,
      virtualTour360Url: virtualTour360Url.trim() || undefined,
      isPublicHidden,
    };

    if (editingProperty) {
      if (clearVastu && hasExistingPropVastu) payload.vastu = null;
      else if (hasExistingPropVastu) payload.vastuShowOnPublic = vastuShowOnPublic;
      await apiClient(`/api/real-estate/properties/${editingProperty._id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      return {
        savedId: editingProperty._id,
        toastMessage: `Updated property "${propTitle.trim()}"`,
      };
    }

    const created = await apiClient<{ success: boolean; property?: RealEstateProperty }>(
      '/api/real-estate/properties',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    const createdId = created?.property?._id || '';
    if (activeFolder?.kind === 'collection' && createdId) {
      await apiClient(`/api/real-estate/directories/${activeFolder._id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          linkedPropertyIds: Array.from(
            new Set([...(activeFolder.linkedPropertyIds || []), createdId])
          ),
        }),
      });
    }
    return {
      savedId: createdId,
      toastMessage: `Added property "${propTitle.trim()}"`,
    };
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
      setSaving(true);
      const res = await persistItem();
      if (!res) return;
      showToast(res.toastMessage);
      await onSaved();
      onClose();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to save record'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAndLaunchVastu = async () => {
    try {
      setLaunchingVastu(true);
      const res = await persistItem();
      if (!res?.savedId) return;
      await onSaved();
      onClose();
      const retParams = new URLSearchParams();
      retParams.set('vertical', 'broker_os');
      retParams.set('tab', 'broker_os');
      retParams.set('subtab', 'properties');
      if (activeFolder?._id) retParams.set('folderId', activeFolder._id);
      if (isUnitMode) retParams.set('reopenUnitId', res.savedId);
      else retParams.set('reopenPropId', res.savedId);
      const returnTo = `/?${retParams.toString()}`;
      const entityParam = isUnitMode
        ? `unitId=${encodeURIComponent(res.savedId)}`
        : `propertyId=${encodeURIComponent(res.savedId)}`;
      router.push(`/broker/vastu?mode=analysis&${entityParam}&autoload=1&returnTo=${encodeURIComponent(returnTo)}`);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to open Vastu Studio'), 'error');
    } finally {
      setLaunchingVastu(false);
    }
  };

  const unitTypeOptions =
    category === 'Corporate'
      ? [...CORPORATE_UNIT_TYPES]
      : category === 'Agricultural'
        ? [...AGRO_UNIT_TYPES]
        : Array.from(new Set([...RESIDENTIAL_UNIT_TYPES, ...(reSettings?.taxonomyConfig?.customUnitTypes || [])]));

  const propTypeOptions =
    category === 'Corporate'
      ? [...CORPORATE_PROP_TYPES]
      : category === 'Agricultural'
        ? [...AGRO_PROP_TYPES]
        : [...RESIDENTIAL_PROP_TYPES];

  const activeExistingVastu = !clearVastu
    ? isUnitMode
      ? editingUnit?.vastu
      : editingProperty?.vastu
    : undefined;
  const hasComputedVastu = Boolean(
    activeExistingVastu && typeof activeExistingVastu.complianceScore === 'number'
  );

  const estAgreementValue =
    isUnitMode && category === 'Agricultural' && areaUnit !== 'Sq.Ft'
      ? Math.max(500000, Math.round(landAreaValue * baseRatePerSqFt * 1000))
      : Math.max(
          500000,
          Math.round(
            carpetAreaSqFt * (baseRatePerSqFt + floor * floorRisePerSqFt) + plcCharge + carParkingCost
          )
        );

  const blocks: SalonPagedFormBlock[] = [
    {
      id: 'item-category',
      content: (
        <div className={CP_FIELD_CELL}>
          <label className={CP_LABEL}>Asset Vertical</label>
          <div className="grid grid-cols-3 gap-1.5">
            {CATEGORY_OPTIONS.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategory(cat);
                  if (isUnitMode) {
                    setUnitType(
                      cat === 'Corporate'
                        ? 'Office Suite'
                        : cat === 'Agricultural'
                          ? 'Agricultural Land'
                          : '3BHK'
                    );
                  } else {
                    setPropType(
                      cat === 'Corporate'
                        ? 'Office'
                        : cat === 'Agricultural'
                          ? 'Agricultural Land'
                          : 'Apartment'
                    );
                  }
                  setAreaUnit(cat === 'Agricultural' ? 'Acres' : 'Sq.Ft');
                }}
                className={`py-1.5 px-2 rounded-xl border text-[11.5px] font-medium cursor-pointer transition-colors ${
                  category === cat
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                    : 'border-slate-200/80 dark:border-white/10 bg-slate-50 dark:bg-zinc-900 text-slate-600 dark:text-zinc-300'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      ),
    },
    ...(isUnitMode
      ? [
          {
            id: 'unit-project',
            content: (
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Mandate Project *</label>
                <ReSelect
                  value={projectId}
                  onChange={setProjectId}
                  options={projects.map((p) => ({
                    value: p._id,
                    label: `${p.name} (${p.city})`,
                  }))}
                />
              </div>
            ),
          },
          {
            id: 'unit-identity',
            content: (
              <div className="grid grid-cols-2 gap-2.5">
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>Unit / Plot No *</label>
                  <input
                    type="text"
                    required
                    data-field-label="Unit Number"
                    placeholder="e.g. A-1204"
                    value={unitNumber}
                    onChange={(e) => setUnitNumber(e.target.value)}
                    className={CP_INPUT}
                  />
                </div>
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>
                    {category === 'Agricultural' ? 'Zone Folder' : 'Tower / Wing'}
                  </label>
                  <input
                    type="text"
                    value={tower}
                    onChange={(e) => setTower(e.target.value)}
                    className={CP_INPUT}
                  />
                </div>
              </div>
            ),
          },
          {
            id: 'unit-specs',
            content: (
              <div className="grid grid-cols-2 gap-2.5">
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>Unit Type</label>
                  <ReSelect
                    value={unitType}
                    onChange={setUnitType}
                    options={unitTypeOptions.map((t) => ({ value: t, label: t }))}
                  />
                </div>
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>Floor</label>
                  <input
                    type="number"
                    min={0}
                    value={floor}
                    onChange={(e) => setFloor(Number(e.target.value))}
                    className={CP_INPUT}
                  />
                </div>
              </div>
            ),
          },
          {
            id: 'unit-facing-rate',
            content: (
              <div className="grid grid-cols-2 gap-2.5">
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>Facing</label>
                  <ReSelect
                    value={facing}
                    onChange={(val) => setFacing(val as RealEstateUnit['facing'])}
                    options={[
                      { value: 'East', label: 'East' },
                      { value: 'North', label: 'North' },
                      { value: 'West', label: 'West' },
                      { value: 'South', label: 'South' },
                      { value: 'Park Facing', label: 'Park Facing' },
                      { value: 'Garden View', label: 'Garden View' },
                      { value: 'Sea View', label: 'Sea View' },
                      { value: 'Main Road', label: 'Main Road' },
                      { value: 'Open Farm View', label: 'Open Farm View' },
                    ]}
                  />
                </div>
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>Base Rate / SqFt</label>
                  <input
                    type="number"
                    min={50}
                    value={baseRatePerSqFt}
                    onChange={(e) => setBaseRatePerSqFt(Number(e.target.value))}
                    className={CP_INPUT}
                  />
                </div>
              </div>
            ),
          },
          {
            id: 'unit-charges',
            content: (
              <div className="grid grid-cols-3 gap-2">
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>Floor Rise</label>
                  <input
                    type="number"
                    min={0}
                    value={floorRisePerSqFt}
                    onChange={(e) => setFloorRisePerSqFt(Number(e.target.value))}
                    className={CP_INPUT}
                  />
                </div>
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>PLC</label>
                  <input
                    type="number"
                    min={0}
                    value={plcCharge}
                    onChange={(e) => setPlcCharge(Number(e.target.value))}
                    className={CP_INPUT}
                  />
                </div>
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>Parking</label>
                  <input
                    type="number"
                    min={0}
                    value={carParkingCost}
                    onChange={(e) => setCarParkingCost(Number(e.target.value))}
                    className={CP_INPUT}
                  />
                </div>
              </div>
            ),
          },
        ]
      : [
          {
            id: 'prop-title',
            content: (
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Property Title *</label>
                <input
                  type="text"
                  required
                  data-field-label="Property Title"
                  value={propTitle}
                  onChange={(e) => setPropTitle(e.target.value)}
                  placeholder="e.g. Worli Sea Face 3BHK"
                  className={CP_INPUT}
                />
              </div>
            ),
          },
          {
            id: 'prop-segments',
            content: (
              <div className="grid grid-cols-2 gap-2.5">
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>Stock Segment</label>
                  <ReSelect
                    value={propCategory}
                    onChange={(val) => setPropCategory(val as typeof propCategory)}
                    options={[
                      { value: 'Resale Direct', label: 'Resale Direct' },
                      { value: 'Primary Developer', label: 'Primary Developer' },
                      { value: 'Rental', label: 'Rental' },
                      { value: 'Co-Broking Network', label: 'Co-Broking Network' },
                    ]}
                  />
                </div>
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>Listing Intent</label>
                  <ReSelect
                    value={propListingType}
                    onChange={(val) => setPropListingType(val as typeof propListingType)}
                    options={[
                      { value: 'Sale', label: 'Sale' },
                      { value: 'Rent', label: 'Rent' },
                      { value: 'Off-Plan', label: 'New Launch' },
                    ]}
                  />
                </div>
              </div>
            ),
          },
          {
            id: 'prop-location',
            content: (
              <div className="grid grid-cols-2 gap-2.5">
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>Locality / Area *</label>
                  <input
                    type="text"
                    required
                    data-field-label="Locality"
                    value={propCommunity}
                    onChange={(e) => setPropCommunity(e.target.value)}
                    placeholder="Bandra West"
                    className={CP_INPUT}
                  />
                </div>
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>City *</label>
                  <input
                    type="text"
                    required
                    data-field-label="City"
                    value={propCity}
                    onChange={(e) => setPropCity(e.target.value)}
                    className={CP_INPUT}
                  />
                </div>
              </div>
            ),
          },
          {
            id: 'prop-type-price',
            content: (
              <div className="grid grid-cols-2 gap-2.5">
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>Property Type</label>
                  <ReSelect
                    value={propType}
                    onChange={setPropType}
                    options={propTypeOptions.map((t) => ({ value: t, label: t }))}
                  />
                </div>
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>Price (INR)</label>
                  <input
                    type="number"
                    required
                    min={10000}
                    value={propPrice}
                    onChange={(e) => setPropPrice(Number(e.target.value))}
                    className={CP_INPUT}
                  />
                </div>
              </div>
            ),
          },
          ...(category === 'Residential'
            ? [
                {
                  id: 'prop-bedrooms-address',
                  content: (
                    <div className="grid grid-cols-3 gap-2">
                      <div className={CP_FIELD_CELL}>
                        <label className={CP_LABEL}>Bedrooms</label>
                        <input
                          type="number"
                          min={0}
                          max={20}
                          value={propBedrooms}
                          onChange={(e) => setPropBedrooms(Number(e.target.value))}
                          className={CP_INPUT}
                        />
                      </div>
                      <div className={`${CP_FIELD_CELL} col-span-2`}>
                        <label className={CP_LABEL}>Building / Street</label>
                        <input
                          type="text"
                          value={propAddress}
                          onChange={(e) => setPropAddress(e.target.value)}
                          placeholder="Building or lane name"
                          className={CP_INPUT}
                        />
                      </div>
                    </div>
                  ),
                },
              ]
            : []),
        ]),
    ...(category === 'Agricultural'
      ? [
          {
            id: 'item-agro-area',
            content: (
              <div className="grid grid-cols-2 gap-2.5">
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>Land Area</label>
                  <input
                    type="number"
                    step={0.1}
                    min={0.1}
                    value={landAreaValue}
                    onChange={(e) => setLandAreaValue(Number(e.target.value))}
                    className={CP_INPUT}
                  />
                </div>
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>Area Unit</label>
                  <ReSelect
                    value={areaUnit}
                    onChange={(val) => setAreaUnit(val as AreaMeasureUnit)}
                    options={[
                      { value: 'Acres', label: 'Acres' },
                      { value: 'Guntha', label: 'Guntha' },
                      { value: 'Hectare', label: 'Hectare' },
                      { value: 'Sq.Ft', label: 'Sq.Ft' },
                    ]}
                  />
                </div>
              </div>
            ),
          },
          {
            id: 'item-agro-survey',
            content: (
              <div className="grid grid-cols-2 gap-2.5">
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>Survey / Gat No.</label>
                  <input
                    type="text"
                    placeholder="Gat 88/2"
                    value={surveyNumber}
                    onChange={(e) => setSurveyNumber(e.target.value)}
                    className={CP_INPUT}
                  />
                </div>
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>NA Status</label>
                  <ReSelect
                    value={naStatus}
                    onChange={(val) => setNaStatus(val as NaStatus)}
                    options={[
                      { value: 'Agricultural', label: 'Agricultural' },
                      { value: 'NA Applied', label: 'NA Applied' },
                      { value: 'NA Approved', label: 'NA Approved' },
                    ]}
                  />
                </div>
              </div>
            ),
          },
        ]
      : [
          {
            id: 'item-carpet-parking',
            content: (
              <div className="grid grid-cols-2 gap-2.5">
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>Carpet Sq.Ft</label>
                  <input
                    type="number"
                    min={50}
                    value={carpetAreaSqFt}
                    onChange={(e) => setCarpetAreaSqFt(Number(e.target.value))}
                    className={CP_INPUT}
                  />
                </div>
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>Parking Type</label>
                  <ReSelect
                    value={parkingType}
                    onChange={(val) => setParkingType(val as ParkingType)}
                    options={[
                      'Stilt',
                      'Basement',
                      'Podium',
                      'MLCP',
                      'Tower Parking',
                      'Open',
                      'None',
                    ].map((p) => ({ value: p, label: p }))}
                  />
                </div>
              </div>
            ),
          },
          {
            id: 'item-valuation-cam',
            content: (
              <div className="grid grid-cols-2 gap-2.5">
                <div className={CP_FIELD_CELL}>
                  <label className={CP_LABEL}>Circle Rate / SqFt</label>
                  <input
                    type="number"
                    min={0}
                    value={circleRatePerSqFt}
                    onChange={(e) => setCircleRatePerSqFt(Number(e.target.value))}
                    className={CP_INPUT}
                  />
                </div>
                {category === 'Corporate' ? (
                  <div className={CP_FIELD_CELL}>
                    <label className={CP_LABEL}>Monthly Rent / CAM</label>
                    <input
                      type="number"
                      min={0}
                      value={isUnitMode ? monthlyLeaseRent : camPerSqFt}
                      onChange={(e) =>
                        isUnitMode
                          ? setMonthlyLeaseRent(Number(e.target.value))
                          : setCamPerSqFt(Number(e.target.value))
                      }
                      className={CP_INPUT}
                    />
                  </div>
                ) : (
                  <div className={CP_FIELD_CELL}>
                    <label className={CP_LABEL}>Parking Slots</label>
                    <input
                      type="number"
                      min={0}
                      max={10}
                      value={parkingSlotsCount}
                      onChange={(e) => setParkingSlotsCount(Number(e.target.value))}
                      className={CP_INPUT}
                    />
                  </div>
                )}
              </div>
            ),
          },
        ]),
    {
      id: 'item-flags',
      content: (
        <div className="space-y-2 pt-0.5">
          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={isOcReceived}
              onChange={(e) => setIsOcReceived(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>OC Received (0% GST ready inventory)</span>
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={isPublicHidden}
              onChange={(e) => setIsPublicHidden(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Hide from Public Share links</span>
          </label>
        </div>
      ),
    },
    {
      id: 'item-media-links',
      content: (
        <div className="space-y-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Floor Plan URL</label>
            <input
              type="url"
              value={floorPlanUrl}
              onChange={(e) => setFloorPlanUrl(e.target.value)}
              placeholder="https://example.com/floor-plan"
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>360° / Walkthrough Link</label>
            <input
              type="url"
              value={virtualTour360Url}
              onChange={(e) => setVirtualTour360Url(e.target.value)}
              placeholder="https://example.com/tour"
              className={CP_INPUT}
            />
          </div>
          <MediaAssetEditor photos={itemPhotos} onPhotosChange={setItemPhotos} />
        </div>
      ),
    },
    {
      id: 'item-vastu-sync',
      content: (
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#111216] border border-slate-200/75 dark:border-white/10 space-y-2">
          {hasComputedVastu && activeExistingVastu ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Compass className="w-4 h-4 text-slate-700 dark:text-zinc-200 shrink-0" />
                  <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    Vastu {activeExistingVastu.complianceScore}/100
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setClearVastu(true)}
                  className="text-[11.5px] font-medium text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                >
                  Remove
                </button>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={vastuShowOnPublic}
                  onChange={(e) => setVastuShowOnPublic(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Show Vastu on public listing link</span>
              </label>
              <button
                type="button"
                disabled={saving || launchingVastu}
                onClick={() => void handleSaveAndLaunchVastu()}
                className={`${CP_SECONDARY_BTN} w-full`}
              >
                <span>{launchingVastu ? 'Opening Studio...' : 'Re-audit Floor Plan'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={saving || launchingVastu}
              onClick={() => void handleSaveAndLaunchVastu()}
              className={`${CP_PRIMARY_BTN} w-full`}
            >
              <Compass className="w-3.5 h-3.5" />
              <span>{launchingVastu ? 'Opening Vastu Studio...' : 'Save & Analyze in Vastu Studio'}</span>
            </button>
          )}
        </div>
      ),
    },
  ];

  const title = isUnitMode
    ? editingUnit
      ? `Edit Unit ${editingUnit.unitNumber}`
      : `Add ${category} Unit`
    : editingProperty
      ? `Edit Property`
      : `Add ${category} Property`;

  const subtitle = isUnitMode
    ? `Est. Value ${formatCompactMoney(estAgreementValue, 'INR')}`
    : propTitle.trim() || 'Resale, mandate & co-broking inventory';

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      <BrokerPagedPanelHeader title={title} subtitle={subtitle} onClose={onClose} />
      <SalonPagedForm
        blocks={blocks}
        resetKey={`${isUnitMode ? 'unit' : 'prop'}-${editingUnit?._id || editingProperty?._id || 'new'}-${category}`}
        onSubmit={handleSubmit}
        onCancel={onClose}
        submitLabel={editingUnit || editingProperty ? 'Save Changes' : isUnitMode ? 'Add Unit' : 'Add Property'}
        submittingLabel="Saving..."
        isSubmitting={saving}
        submitButtonClassName="bg-emerald-600 hover:bg-emerald-500 text-white"
        footerClassName="!bg-transparent !border-t-0"
      />
    </div>
  );
};

// ── 7. Book Site Visit Directly from Unit / Property (Paged) ──────────────────

const VISIT_TIME_OPTIONS = [
  '09:30', '10:00', '10:30', '11:00', '11:30', '12:00',
  '12:30', '14:00', '14:30', '15:00', '15:30', '16:00',
  '16:30', '17:00', '17:30', '18:00', '18:30', '19:00',
].map((t) => ({ value: t, label: t }));

export const BrokerBookVisitFormPanel: React.FC<{
  targetTitle: string;
  leads: RealEstateLead[];
  staffList: DeveloperStaffMember[];
  initialBuyerName?: string;
  initialBuyerPhone?: string;
  onClose: () => void;
  onBooked?: () => Promise<void> | void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({
  targetTitle,
  leads,
  staffList,
  initialBuyerName = '',
  initialBuyerPhone = '',
  onClose,
  onBooked,
  showToast,
}) => {
  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [clientName, setClientName] = useState(initialBuyerName);
  const [clientPhone, setClientPhone] = useState(initialBuyerPhone);
  const [visitDate, setVisitDate] = useState(() => new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [visitTime, setVisitTime] = useState('11:00');
  const [agentName, setAgentName] = useState(staffList[0]?.name || 'Rohan Deshmukh');
  const [pickupLocation, setPickupLocation] = useState('Client Residence');
  const [driverAssigned, setDriverAssigned] = useState('Self-Drive / Field Escort');
  const [saving, setSaving] = useState(false);

  const handleSelectLead = (leadId: string) => {
    setSelectedLeadId(leadId);
    const hit = leads.find((l) => l._id === leadId);
    if (hit) {
      setClientName(hit.fullName || hit.name);
      setClientPhone(hit.phone || '');
      if (hit.assignedAgentName) setAgentName(hit.assignedAgentName);
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
      setSaving(true);
      const isoDateTime = new Date(`${visitDate}T${visitTime}:00`).toISOString();
      await apiClient('/api/real-estate/site-visits', {
        method: 'POST',
        body: JSON.stringify({
          vertical: 'broker_os',
          leadId: selectedLeadId || undefined,
          clientName: clientName.trim(),
          clientPhone: clientPhone.trim(),
          projectNameOrProperty: targetTitle,
          agentName: agentName.trim() || 'Advisor',
          cabPickupLocation: pickupLocation.trim(),
          driverAssigned: driverAssigned.trim(),
          scheduledAt: isoDateTime,
          status: 'Scheduled',
        }),
      });
      showToast(`Scheduled site visit for ${clientName.trim()}`);
      await onBooked?.();
      onClose();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to schedule site visit'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const blocks: SalonPagedFormBlock[] = [
    ...(leads.length > 0
      ? [
          {
            id: 'visit-lead-picker',
            content: (
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Pick Buyer from CRM</label>
                <ReSelect
                  value={selectedLeadId}
                  onChange={handleSelectLead}
                  searchable
                  placeholder="Optional: quick fill buyer"
                  options={leads.slice(0, 80).map((l) => ({
                    value: l._id,
                    label: `${l.fullName || l.name} (${l.phone})`,
                  }))}
                />
              </div>
            ),
          },
        ]
      : []),
    {
      id: 'visit-buyer-fields',
      content: (
        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Buyer Name *</label>
            <input
              type="text"
              required
              data-field-label="Buyer Name"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="e.g. Karanvir Malhotra"
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Phone *</label>
            <input
              type="tel"
              required
              data-field-label="Phone"
              value={clientPhone}
              onChange={(e) => setClientPhone(e.target.value)}
              placeholder="+91 98200 00000"
              className={CP_INPUT}
            />
          </div>
        </div>
      ),
    },
    {
      id: 'visit-schedule-slot',
      content: (
        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Visit Date</label>
            <SalonDatePicker value={visitDate} onValueChange={setVisitDate} />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Slot Time</label>
            <ReSelect value={visitTime} onChange={setVisitTime} options={VISIT_TIME_OPTIONS} />
          </div>
        </div>
      ),
    },
    {
      id: 'visit-rep-pickup',
      content: (
        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Field Escort / Rep</label>
            {staffList.length > 0 ? (
              <ReSelect
                value={agentName}
                onChange={setAgentName}
                options={staffList.map((s) => ({ value: s.name, label: s.name }))}
              />
            ) : (
              <input
                type="text"
                value={agentName}
                onChange={(e) => setAgentName(e.target.value)}
                className={CP_INPUT}
              />
            )}
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Pickup Point</label>
            <input
              type="text"
              value={pickupLocation}
              onChange={(e) => setPickupLocation(e.target.value)}
              className={CP_INPUT}
            />
          </div>
        </div>
      ),
    },
    {
      id: 'visit-cab',
      content: (
        <div className={CP_FIELD_CELL}>
          <label className={CP_LABEL}>Transport / Cab Mode</label>
          <input
            type="text"
            value={driverAssigned}
            onChange={(e) => setDriverAssigned(e.target.value)}
            className={CP_INPUT}
          />
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      <BrokerPagedPanelHeader
        title="Schedule Site Visit"
        subtitle={targetTitle}
        onClose={onClose}
      />
      <SalonPagedForm
        blocks={blocks}
        resetKey={`visit-${targetTitle}`}
        onSubmit={handleSubmit}
        onCancel={onClose}
        submitLabel="Schedule Visit"
        submittingLabel="Scheduling..."
        isSubmitting={saving}
        submitButtonClassName="bg-emerald-600 hover:bg-emerald-500 text-white"
        footerClassName="!bg-transparent !border-t-0"
      />
    </div>
  );
};

// ── 8. Create Deal (Paged, Linked to Real Buyer & Unit/Property) ──────────────

export const BrokerCreateDealFormPanel: React.FC<{
  unit?: RealEstateUnit | null;
  property?: RealEstateProperty | null;
  mandate?: RealEstateMandate;
  leads: RealEstateLead[];
  staffList: DeveloperStaffMember[];
  onClose: () => void;
  onCreated?: () => Promise<void> | void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({
  unit,
  property,
  mandate,
  leads,
  staffList,
  onClose,
  onCreated,
  showToast,
}) => {
  const defaultTitle = unit
    ? `${unit.projectName} · Unit ${unit.unitNumber}`
    : property
      ? property.title
      : '';
  const defaultPrice = unit ? unit.totalAgreementValue : property?.price || 25000000;
  const defaultSlab = mandate?.commissionSlabPct ?? 2.5;

  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [propertyTitle, setPropertyTitle] = useState(defaultTitle);
  const [clientName, setClientName] = useState(unit?.heldByBuyerName || '');
  const [clientPhone, setClientPhone] = useState('');
  const [agentName, setAgentName] = useState(unit?.heldByAgentName || staffList[0]?.name || 'Rohan Deshmukh');
  const [stage, setStage] = useState<
    'Qualified' | 'Proposal' | 'Negotiation' | 'Token Received' | 'Agreement Executed'
  >('Token Received');
  const [dealValue, setDealValue] = useState(String(defaultPrice));
  const [commissionPct, setCommissionPct] = useState(String(defaultSlab));
  const [tokenAmount, setTokenAmount] = useState('500000');
  const [dealType, setDealType] = useState<'Sale' | 'Lease' | 'Off-Plan Booking'>(
    property?.listingType === 'Rent' ? 'Lease' : unit ? 'Off-Plan Booking' : 'Sale'
  );
  const [isCoBrokered, setIsCoBrokered] = useState(false);
  const [partnerBrokerName, setPartnerBrokerName] = useState('');
  const [splitRatio, setSplitRatio] = useState('50:50');
  const [saving, setSaving] = useState(false);
  const [defaultCloseIso] = useState(() => new Date(Date.now() + 30 * 86400000).toISOString());

  const handleSelectLead = (leadId: string) => {
    setSelectedLeadId(leadId);
    const hit = leads.find((l) => l._id === leadId);
    if (hit) {
      setClientName(hit.fullName || hit.name);
      setClientPhone(hit.phone || '');
      if (hit.assignedAgentName) setAgentName(hit.assignedAgentName);
    }
  };

  const numericVal = Math.max(10000, Number(dealValue || 0));
  const numericSlab = Math.max(0, Number(commissionPct || 0));
  const grossCommission = Math.round(numericVal * (numericSlab / 100));

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
      setSaving(true);
      await apiClient('/api/real-estate/deals', {
        method: 'POST',
        body: JSON.stringify({
          vertical: 'broker_os',
          leadId: selectedLeadId || undefined,
          clientName: clientName.trim(),
          clientPhone: clientPhone.trim() || '+919820000000',
          agentName: agentName.trim() || 'Advisor',
          propertyOrUnitTitle: propertyTitle.trim(),
          projectId: unit?.projectId,
          projectName: unit?.projectName,
          unitId: unit?._id,
          unitNumber: unit?.unitNumber,
          mandateId: mandate?._id,
          dealType,
          dealCategory: unit ? 'Primary Developer' : property?.inventoryCategory === 'Rental' ? 'Rental' : 'Resale',
          dealValue: numericVal,
          commissionPercentage: numericSlab,
          grossCommission,
          tokenAmount: Number(tokenAmount || 0),
          currency: unit?.currency || property?.currency || 'INR',
          stage,
          country: 'IN',
          expectedCloseDate: defaultCloseIso,
          ...(isCoBrokered && partnerBrokerName.trim()
            ? {
                coBroker: {
                  isCoBrokered: true,
                  partnerBrokerName: partnerBrokerName.trim(),
                  splitRatio,
                },
              }
            : {}),
        }),
      });
      showToast(`Created deal for ${clientName.trim()} (${formatCompactMoney(numericVal, unit?.currency || 'INR')}).`);
      await onCreated?.();
      onClose();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to create deal'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const blocks: SalonPagedFormBlock[] = [
    ...(leads.length > 0
      ? [
          {
            id: 'deal-lead-picker',
            content: (
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Select Buyer (CRM)</label>
                <ReSelect
                  value={selectedLeadId}
                  onChange={handleSelectLead}
                  searchable
                  placeholder="Optional: pick existing buyer"
                  options={leads.slice(0, 80).map((l) => ({
                    value: l._id,
                    label: `${l.fullName || l.name} (${l.phone})`,
                  }))}
                />
              </div>
            ),
          },
        ]
      : []),
    {
      id: 'deal-buyer-details',
      content: (
        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Buyer Name *</label>
            <input
              type="text"
              required
              data-field-label="Buyer Name"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="e.g. Elena Rostova"
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Phone *</label>
            <input
              type="tel"
              required
              data-field-label="Buyer Phone"
              value={clientPhone}
              onChange={(e) => setClientPhone(e.target.value)}
              placeholder="+91 98200 00000"
              className={CP_INPUT}
            />
          </div>
        </div>
      ),
    },
    ...(!unit && !property
      ? [
          {
            id: 'deal-property-title',
            content: (
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Unit / Property Title *</label>
                <input
                  type="text"
                  required
                  data-field-label="Property Title"
                  value={propertyTitle}
                  onChange={(e) => setPropertyTitle(e.target.value)}
                  placeholder="e.g. Worli Sea Face 3BHK"
                  className={CP_INPUT}
                />
              </div>
            ),
          },
        ]
      : []),
    {
      id: 'deal-stage-type',
      content: (
        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Pipeline Stage</label>
            <ReSelect
              value={stage}
              onChange={(val) => setStage(val as typeof stage)}
              options={[
                { value: 'Qualified', label: 'Qualified' },
                { value: 'Proposal', label: 'Proposal' },
                { value: 'Negotiation', label: 'Negotiation' },
                { value: 'Token Received', label: 'Token Received' },
                { value: 'Agreement Executed', label: 'Agreement Executed' },
              ]}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Deal Type</label>
            <ReSelect
              value={dealType}
              onChange={(val) => setDealType(val as typeof dealType)}
              options={[
                { value: 'Off-Plan Booking', label: 'Mandate Booking' },
                { value: 'Sale', label: 'Resale / Direct' },
                { value: 'Lease', label: 'Lease / Rental' },
              ]}
            />
          </div>
        </div>
      ),
    },
    {
      id: 'deal-value-slab',
      content: (
        <div className="grid grid-cols-3 gap-2">
          <div className={`${CP_FIELD_CELL} col-span-2`}>
            <label className={CP_LABEL}>Deal Value (INR)</label>
            <input
              type="number"
              required
              min={10000}
              value={dealValue}
              onChange={(e) => setDealValue(e.target.value)}
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Slab (%)</label>
            <input
              type="number"
              step="0.25"
              min={0}
              max={25}
              value={commissionPct}
              onChange={(e) => setCommissionPct(e.target.value)}
              className={CP_INPUT}
            />
          </div>
        </div>
      ),
    },
    {
      id: 'deal-token-agent',
      content: (
        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Token Amount</label>
            <input
              type="number"
              min={0}
              value={tokenAmount}
              onChange={(e) => setTokenAmount(e.target.value)}
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Closing Advisor</label>
            {staffList.length > 0 ? (
              <ReSelect
                value={agentName}
                onChange={setAgentName}
                options={staffList.map((s) => ({ value: s.name, label: s.name }))}
              />
            ) : (
              <input
                type="text"
                value={agentName}
                onChange={(e) => setAgentName(e.target.value)}
                className={CP_INPUT}
              />
            )}
          </div>
        </div>
      ),
    },
    {
      id: 'deal-cobroke-toggle',
      content: (
        <div className="space-y-2 pt-0.5">
          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={isCoBrokered}
              onChange={(e) => setIsCoBrokered(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Co-Broked deal (lock partner brokerage split)</span>
          </label>
          {isCoBrokered && (
            <div className="grid grid-cols-3 gap-2">
              <div className={`${CP_FIELD_CELL} col-span-2`}>
                <label className={CP_LABEL}>Partner Broker</label>
                <input
                  type="text"
                  value={partnerBrokerName}
                  onChange={(e) => setPartnerBrokerName(e.target.value)}
                  placeholder="Agency name"
                  className={CP_INPUT}
                />
              </div>
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Split</label>
                <ReSelect
                  value={splitRatio}
                  onChange={setSplitRatio}
                  options={[
                    { value: '50:50', label: '50:50' },
                    { value: '60:40', label: '60:40' },
                    { value: '70:30', label: '70:30' },
                  ]}
                />
              </div>
            </div>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      <BrokerPagedPanelHeader
        title="Create Deal"
        subtitle={`${defaultTitle || 'New Transaction'} · Est. Fee ${formatCompactMoney(grossCommission, unit?.currency || 'INR')}`}
        onClose={onClose}
      />
      <SalonPagedForm
        blocks={blocks}
        resetKey={`create-deal-${unit?._id || property?._id || 'manual'}`}
        onSubmit={handleSubmit}
        onCancel={onClose}
        submitLabel="Create Deal"
        submittingLabel="Creating..."
        isSubmitting={saving}
        submitButtonClassName="bg-emerald-600 hover:bg-emerald-500 text-white"
        footerClassName="!bg-transparent !border-t-0"
      />
    </div>
  );
};
