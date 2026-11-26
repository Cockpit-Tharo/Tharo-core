'use client';

import React, { useState } from 'react';
import { apiClient } from '@/lib/api';
import type { RealEstateMandate } from '@/types/realEstate';
import { ReModal } from '../shared/RealEstatePrimitives';
import { ReSelect } from '../shared/ReSelect';
import { extractErrorMessage } from '../shared/realEstateUtils';
import {
  CP_FIELD_CELL,
  CP_INPUT,
  CP_LABEL,
  CP_PRIMARY_BTN,
  CP_SECONDARY_BTN,
} from './BrokerTahoePrimitives';

interface BrokerMandateModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

/**
 * Modal for creating a standalone Channel Partner Mandate Project inside Finder.
 * Automatically creates the synced project root and tower folders on the backend.
 */
export const BrokerMandateModal: React.FC<BrokerMandateModalProps> = ({
  open,
  onClose,
  onSaved,
  showToast,
}) => {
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.projectName.trim() || !form.developerName.trim()) {
      showToast('Project name and developer client name are required.', 'error');
      return;
    }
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
      setForm({
        projectName: '',
        developerName: '',
        reraNumber: '',
        city: 'Mumbai',
        location: '',
        mandateType: 'Sole Selling',
        commissionSlabPct: '2.5',
        targetUnits: '24',
      });
      await onSaved();
      onClose();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to create mandate project.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ReModal
      open={open}
      onClose={onClose}
      title="New Mandated Project Folder"
      subtitle="Creates a standalone Channel Partner project folder with tower stacking and live 60-minute holds"
      maxWidthClass="max-w-lg"
      footer={
        <>
          <button type="button" onClick={onClose} className={CP_SECONDARY_BTN}>
            Cancel
          </button>
          <button
            type="submit"
            form="cp-explorer-mandate-form"
            disabled={saving}
            className={CP_PRIMARY_BTN}
          >
            {saving ? 'Creating...' : 'Create Mandate Folder'}
          </button>
        </>
      }
    >
      <form id="cp-explorer-mandate-form" onSubmit={handleSubmit} className="space-y-3 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Project Name</label>
            <input
              type="text"
              required
              value={form.projectName}
              onChange={(e) => setForm((p) => ({ ...p, projectName: e.target.value }))}
              placeholder="e.g. Emerald Bay Residences"
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Developer / Client Name</label>
            <input
              type="text"
              required
              value={form.developerName}
              onChange={(e) => setForm((p) => ({ ...p, developerName: e.target.value }))}
              placeholder="e.g. Keystone Infra LLP"
              className={CP_INPUT}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Commission Slab (%)</label>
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
              value={form.targetUnits}
              onChange={(e) => setForm((p) => ({ ...p, targetUnits: e.target.value }))}
              className={CP_INPUT}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
            <label className={CP_LABEL}>Micro-Market / Location</label>
            <input
              type="text"
              value={form.location}
              onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))}
              placeholder="Worli / Indiranagar"
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>RERA Number</label>
            <input
              type="text"
              value={form.reraNumber}
              onChange={(e) => setForm((p) => ({ ...p, reraNumber: e.target.value }))}
              placeholder="MH-RERA-P518..."
              className={CP_INPUT}
            />
          </div>
        </div>
      </form>
    </ReModal>
  );
};

interface BrokerBulkUnitsModalProps {
  mandate: RealEstateMandate | null;
  defaultTower?: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

/**
 * Bulk tower-floor stacking generator for any Mandated Project in Channel Partner OS.
 */
export const BrokerBulkUnitsModal: React.FC<BrokerBulkUnitsModalProps> = ({
  mandate,
  defaultTower,
  onClose,
  onSaved,
  showToast,
}) => {
  const [saving, setSaving] = useState(false);
  const [towerOverride, setTowerOverride] = useState<string | null>(null);
  const [startFloor, setStartFloor] = useState('1');
  const [endFloor, setEndFloor] = useState('5');
  const [unitsPerFloor, setUnitsPerFloor] = useState('4');
  const [unitType, setUnitType] = useState('3BHK');
  const [carpetAreaSqFt, setCarpetAreaSqFt] = useState('1320');
  const [baseRatePerSqFt, setBaseRatePerSqFt] = useState('19500');
  const [isOcReceived, setIsOcReceived] = useState(false);

  const effectiveTower = towerOverride ?? (defaultTower || 'Tower A');

  const handleClose = () => {
    setTowerOverride(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mandate) return;
    try {
      setSaving(true);
      const res = await apiClient<{ success: boolean; count: number }>(
        `/api/real-estate/cp/mandates/${mandate._id}/units/bulk-generate`,
        {
          method: 'POST',
          body: JSON.stringify({
            tower: effectiveTower.trim() || 'Tower A',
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
      setTowerOverride(null);
      await onSaved();
      onClose();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Bulk unit generation failed.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ReModal
      open={Boolean(mandate)}
      onClose={handleClose}
      title={mandate ? `Bulk Generate Units · ${mandate.projectName}` : 'Bulk Generate Units'}
      subtitle="Creates tower wing folders and floor inventory ready for Stacking and Quick View"
      maxWidthClass="max-w-lg"
      footer={
        <>
          <button type="button" onClick={handleClose} className={CP_SECONDARY_BTN}>
            Cancel
          </button>
          <button
            type="submit"
            form="cp-explorer-bulk-units-form"
            disabled={saving}
            className={CP_PRIMARY_BTN}
          >
            {saving ? 'Generating...' : 'Generate Tower Grid'}
          </button>
        </>
      }
    >
      <form id="cp-explorer-bulk-units-form" onSubmit={handleSubmit} className="space-y-3 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Tower</label>
            <input
              type="text"
              value={effectiveTower}
              onChange={(e) => setTowerOverride(e.target.value)}
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Start Floor</label>
            <input
              type="number"
              value={startFloor}
              onChange={(e) => setStartFloor(e.target.value)}
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>End Floor</label>
            <input
              type="number"
              value={endFloor}
              onChange={(e) => setEndFloor(e.target.value)}
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Units / Floor</label>
            <input
              type="number"
              value={unitsPerFloor}
              onChange={(e) => setUnitsPerFloor(e.target.value)}
              className={CP_INPUT}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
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
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Carpet Area (sq.ft)</label>
            <input
              type="number"
              value={carpetAreaSqFt}
              onChange={(e) => setCarpetAreaSqFt(e.target.value)}
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Base Rate / sq.ft</label>
            <input
              type="number"
              value={baseRatePerSqFt}
              onChange={(e) => setBaseRatePerSqFt(e.target.value)}
              className={CP_INPUT}
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-zinc-300 cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={isOcReceived}
            onChange={(e) => setIsOcReceived(e.target.checked)}
            className="rounded border-slate-300"
          />
          <span>OC Received (0% GST ready-to-move inventory)</span>
        </label>
      </form>
    </ReModal>
  );
};
