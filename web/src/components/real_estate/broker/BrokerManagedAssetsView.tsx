'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Globe,
  KeyRound,
  ListChecks,
  MessageSquare,
  Phone,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { RealEstateManagedAsset } from '@/types/realEstate';

type AssetHandoverStatus = NonNullable<RealEstateManagedAsset['handoverStatus']>;
type KeyCustodyStatus = NonNullable<RealEstateManagedAsset['keyCustody']['status']>;
type AssetMandateStatus = RealEstateManagedAsset['mandateStatus'];
type SocietyNocStatus = RealEstateManagedAsset['societyNocStatus'];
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

const HANDOVER_STATUS_OPTIONS: AssetHandoverStatus[] = [
  'Pending Inspection',
  'Snagging Active',
  'Handed Over',
  'Leased'
];

const KEY_CUSTODY_OPTIONS: KeyCustodyStatus[] = [
  'With Office',
  'With Owner',
  'With Tenant'
];

const KEY_CUSTODY_BADGE: Record<string, string> = {
  'With Office': 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
  'With Owner': 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25',
  'With Tenant': 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25'
};

// ── Managed Asset Detail Inspector ────────────────────────────────────────────

export const BrokerAssetDetailInspector: React.FC<{
  asset: RealEstateManagedAsset;
  onClose: () => void;
  onUpdated: (asset: RealEstateManagedAsset) => void;
  onDelete: (asset: RealEstateManagedAsset, anchorEl: HTMLElement | null) => void;
  onConvertToResale?: (asset: RealEstateManagedAsset) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ asset, onClose, onUpdated, onDelete, onConvertToResale, showToast }) => {
  const [nriFlag, setNriFlag] = useState(
    Boolean(asset.nriFlag || asset.ownerType === 'NRI Investor')
  );
  const [ownerTimezone, setOwnerTimezone] = useState(
    asset.ownerTimezone || (asset.nriFlag ? 'EST (UTC-05:00)' : 'IST (UTC+05:30)')
  );
  const [ownerWhatsapp, setOwnerWhatsapp] = useState(asset.ownerWhatsapp || asset.ownerPhone || '');
  const [handoverStatus, setHandoverStatus] = useState<AssetHandoverStatus>(
    asset.handoverStatus || 'Pending Inspection'
  );
  const [mandateStatus, setMandateStatus] = useState<AssetMandateStatus>(
    asset.mandateStatus || 'Managed Leasing'
  );
  const [keyCustodyStatus, setKeyCustodyStatus] = useState<KeyCustodyStatus>(
    asset.keyCustody?.status || 'With Office'
  );
  const [keysHeldCount, setKeysHeldCount] = useState(
    String(asset.keyCustody?.keysHeldCount ?? 2)
  );
  const [accessCardsCount, setAccessCardsCount] = useState(
    String(asset.keyCustody?.accessCardsCount ?? 2)
  );
  const [lockerSlot, setLockerSlot] = useState(asset.keyCustody?.lockerSlot || '');
  const [societyNocStatus, setSocietyNocStatus] = useState<SocietyNocStatus>(
    asset.societyNocStatus || 'Pending Developer NOC'
  );
  const [resaleFlag, setResaleFlag] = useState(
    Boolean(asset.resaleOpportunityFlag || asset.mandateStatus === 'Resale Watch')
  );
  const [notes, setNotes] = useState(asset.notes || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setNriFlag(Boolean(asset.nriFlag || asset.ownerType === 'NRI Investor'));
    setOwnerTimezone(asset.ownerTimezone || (asset.nriFlag ? 'EST (UTC-05:00)' : 'IST (UTC+05:30)'));
    setOwnerWhatsapp(asset.ownerWhatsapp || asset.ownerPhone || '');
    setHandoverStatus(asset.handoverStatus || 'Pending Inspection');
    setMandateStatus(asset.mandateStatus || 'Managed Leasing');
    setKeyCustodyStatus(asset.keyCustody?.status || 'With Office');
    setKeysHeldCount(String(asset.keyCustody?.keysHeldCount ?? 2));
    setAccessCardsCount(String(asset.keyCustody?.accessCardsCount ?? 2));
    setLockerSlot(asset.keyCustody?.lockerSlot || '');
    setSocietyNocStatus(asset.societyNocStatus || 'Pending Developer NOC');
    setResaleFlag(Boolean(asset.resaleOpportunityFlag || asset.mandateStatus === 'Resale Watch'));
    setNotes(asset.notes || '');
  }, [asset]);

  const handleSave = async () => {
    try {
      setSaving(true);
      const res = await apiClient<{ success: boolean; asset: RealEstateManagedAsset }>(
        `/api/real-estate/broker/operations/assets/${asset._id}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            nriFlag,
            ownerType: nriFlag ? 'NRI Investor' : 'Domestic Investor',
            ownerTimezone,
            ownerWhatsapp: ownerWhatsapp.trim(),
            handoverStatus,
            mandateStatus: resaleFlag ? 'Resale Watch' : mandateStatus,
            resaleOpportunityFlag: resaleFlag,
            societyNocStatus,
            notes: notes.trim() || undefined,
            keyCustody: {
              status: keyCustodyStatus,
              keysHeldCount: Number(keysHeldCount || 0),
              accessCardsCount: Number(accessCardsCount || 0),
              parkingStickersCount: asset.keyCustody?.parkingStickersCount ?? 1,
              lockerSlot: lockerSlot.trim() || undefined,
              custodianName:
                keyCustodyStatus === 'With Office'
                  ? 'Office Vault'
                  : keyCustodyStatus === 'With Owner'
                  ? asset.ownerName
                  : 'Current Tenant'
            }
          })
        }
      );
      if (res?.asset) {
        onUpdated(res.asset);
        showToast(`Updated ${asset.propertyTitle} (${asset.unitNumber}).`);
      }
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to update managed asset.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const openWhatsAppOwner = () => {
    const phoneDigits = (ownerWhatsapp || asset.ownerPhone || '').replace(/[^0-9]/g, '');
    const msg = `Namaste ${asset.ownerName}, sharing an asset update for ${asset.propertyTitle} (${asset.unitNumber}). Key Custody: ${keyCustodyStatus}, Handover Status: ${handoverStatus}.`;
    const base = phoneDigits ? `https://wa.me/${phoneDigits}` : 'https://wa.me/';
    window.open(`${base}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
      <div className="px-4 pt-3.5 pb-2.5 flex items-start justify-between gap-2 shrink-0 border-b border-slate-200/70 dark:border-white/10">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-teal-700 dark:text-teal-300 tabular-nums">
            <span>{asset.assetCode}</span>
            <span>·</span>
            <span>Unit {asset.unitNumber}</span>
            {nriFlag && (
              <span className="px-1.5 py-0.5 rounded-md bg-purple-500/12 text-purple-700 dark:text-purple-300">
                NRI Owner
              </span>
            )}
          </div>
          <h3 className="text-[15px] font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug mt-0.5">
            {asset.propertyTitle}
          </h3>
          <p className="text-xs text-slate-600 dark:text-zinc-400 tabular-nums mt-0.5">
            {asset.ownerName} · {asset.ownerPhone}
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
        {/* Owner & NRI Preferences */}
        <div className="p-3 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300" />
              <span>Owner Contact &amp; Residency</span>
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={openWhatsAppOwner}
                data-tahoe-tooltip="WhatsApp Owner"
                aria-label="WhatsApp Owner"
                className="h-7 px-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <MessageSquare className="w-3 h-3" />
                <span>WhatsApp</span>
              </button>
              <a
                href={`tel:${asset.ownerPhone}`}
                aria-label="Call Owner"
                className="h-7 w-7 rounded-lg border border-slate-200/80 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] inline-flex items-center justify-center text-slate-700 dark:text-zinc-200"
              >
                <Phone className="w-3 h-3" />
              </a>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Owner Residency</label>
              <SalonSelect
                value={nriFlag ? 'NRI' : 'Resident'}
                onValueChange={(val) => setNriFlag(val === 'NRI')}
                className={CP_INPUT}
              >
                <option value="Resident">Resident Indian</option>
                <option value="NRI">NRI / OCI Investor</option>
              </SalonSelect>
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Preferred Timezone</label>
              <SalonSelect
                value={ownerTimezone}
                onValueChange={setOwnerTimezone}
                className={CP_INPUT}
              >
                <option value="IST (UTC+05:30)">IST (UTC+05:30)</option>
                <option value="GST (UTC+04:00)">GST (UTC+04:00)</option>
                <option value="SGT (UTC+08:00)">SGT (UTC+08:00)</option>
                <option value="GMT (London)">GMT / BST (London)</option>
                <option value="EST (UTC-05:00)">EST (North America)</option>
              </SalonSelect>
            </div>
          </div>

          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Owner WhatsApp Number</label>
            <input
              type="tel"
              value={ownerWhatsapp}
              onChange={(e) => setOwnerWhatsapp(e.target.value)}
              className={`${CP_INPUT} tabular-nums`}
            />
          </div>
        </div>

        {/* Key Custody & Vault */}
        <div className="p-3 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 space-y-2.5">
          <div className="font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
            <KeyRound className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Key Custody &amp; Handover Readiness</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Key Custody Status</label>
              <SalonSelect
                value={keyCustodyStatus}
                onValueChange={(val) => setKeyCustodyStatus(val as KeyCustodyStatus)}
                className={CP_INPUT}
              >
                {KEY_CUSTODY_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </SalonSelect>
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Locker / Board Slot</label>
              <input
                type="text"
                value={lockerSlot}
                onChange={(e) => setLockerSlot(e.target.value)}
                placeholder="Key Cabinet B-12"
                className={CP_INPUT}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Keys Held</label>
              <input
                type="number"
                min={0}
                value={keysHeldCount}
                onChange={(e) => setKeysHeldCount(e.target.value)}
                className={`${CP_INPUT} tabular-nums`}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Access Cards / Fobs</label>
              <input
                type="number"
                min={0}
                value={accessCardsCount}
                onChange={(e) => setAccessCardsCount(e.target.value)}
                className={`${CP_INPUT} tabular-nums`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Handover Status</label>
              <SalonSelect
                value={handoverStatus}
                onValueChange={(val) => setHandoverStatus(val as AssetHandoverStatus)}
                className={CP_INPUT}
              >
                {HANDOVER_STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </SalonSelect>
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Society / Developer NOC</label>
              <SalonSelect
                value={societyNocStatus}
                onValueChange={(val) => setSocietyNocStatus(val as SocietyNocStatus)}
                className={CP_INPUT}
              >
                <option value="Pending Developer NOC">Pending Developer NOC</option>
                <option value="Society Formed">Society Formed</option>
                <option value="Share Certificate Issued">Share Certificate Issued</option>
                <option value="Not Applicable">Not Applicable</option>
              </SalonSelect>
            </div>
          </div>
        </div>

        {/* Mandate & Resale Watch */}
        <div className="p-3 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Portfolio Mandate</label>
              <SalonSelect
                value={mandateStatus}
                onValueChange={(val) => setMandateStatus(val as AssetMandateStatus)}
                className={CP_INPUT}
              >
                <option value="Handover In Progress">Handover In Progress</option>
                <option value="Ready to Occupy">Ready to Occupy</option>
                <option value="Managed Leasing">Managed Leasing</option>
                <option value="Self-Occupied">Self-Occupied</option>
                <option value="Resale Watch">Resale Watch</option>
              </SalonSelect>
            </div>
            <div className="flex items-end">
              <button
                type="button"
                onClick={() => setResaleFlag((v) => !v)}
                className={`w-full h-9 px-3 rounded-xl border text-xs font-semibold flex items-center justify-between cursor-pointer ${
                  resaleFlag
                    ? 'border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300'
                    : 'border-slate-200/80 dark:border-white/12 bg-white/70 dark:bg-white/[0.04] text-slate-700 dark:text-zinc-300'
                }`}
              >
                <span>Flag for Resale Exit</span>
                <span>{resaleFlag ? 'Active' : 'Off'}</span>
              </button>
            </div>
          </div>

          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Custody &amp; Maintenance Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Power-of-Attorney filed or repaint before possession"
              className={CP_INPUT}
            />
          </div>

          {onConvertToResale && (
            <button
              type="button"
              onClick={() => onConvertToResale(asset)}
              className={CP_SECONDARY_BTN}
            >
              <Sparkles className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300" />
              <span>Convert Asset to Resale Mandate Lead</span>
            </button>
          )}
        </div>
      </div>

      <div className="px-4 py-3 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={(e) => onDelete(asset, e.currentTarget)}
          className="h-8 px-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-semibold inline-flex items-center gap-1 hover:bg-rose-500/15 cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Delete</span>
        </button>

        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className={CP_PRIMARY_BTN}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>{saving ? 'Saving' : 'Save Asset Changes'}</span>
        </button>
      </div>
    </div>
  );
};

// ── New Managed Asset Inspector ───────────────────────────────────────────────

export const BrokerAssetFormInspector: React.FC<{
  onClose: () => void;
  onSaved: () => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ onClose, onSaved, showToast }) => {
  const [propertyTitle, setPropertyTitle] = useState('');
  const [unitNumber, setUnitNumber] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [ownerResidency, setOwnerResidency] = useState<'Resident' | 'NRI'>('Resident');
  const [ownerTimezone, setOwnerTimezone] = useState('IST (UTC+05:30)');
  const [keyCustodyStatus, setKeyCustodyStatus] = useState<KeyCustodyStatus>('With Office');
  const [handoverStatus, setHandoverStatus] = useState<AssetHandoverStatus>('Pending Inspection');
  const [mandateStatus, setMandateStatus] = useState<AssetMandateStatus>('Managed Leasing');
  const [managementFeePct, setManagementFeePct] = useState('8');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!propertyTitle.trim() || !unitNumber.trim() || !ownerName.trim()) {
      showToast('Property title, unit number, and owner name are required.', 'error');
      return;
    }
    try {
      setSaving(true);
      await apiClient('/api/real-estate/broker/operations/assets', {
        method: 'POST',
        body: JSON.stringify({
          propertyTitle: propertyTitle.trim(),
          unitNumber: unitNumber.trim(),
          ownerName: ownerName.trim(),
          ownerPhone: ownerPhone.trim() || '+91 98200 00000',
          ownerWhatsapp: ownerPhone.trim() || '+91 98200 00000',
          nriFlag: ownerResidency === 'NRI',
          ownerType: ownerResidency === 'NRI' ? 'NRI Investor' : 'Domestic Investor',
          ownerTimezone,
          keyCustodyStatus,
          handoverStatus,
          mandateStatus,
          managementFeePct: Number(managementFeePct || 8)
        })
      });
      showToast(`Registered ${propertyTitle.trim()} (${unitNumber.trim()}) under Managed Assets.`);
      await onSaved();
      onClose();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to create managed asset.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const blocks: SalonPagedFormBlock[] = [
    {
      id: 'asset-unit',
      content: (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className={`${CP_FIELD_CELL} sm:col-span-2`}>
            <label className={CP_LABEL}>Property / Project Title *</label>
            <input
              type="text"
              required
              data-field-label="Property Title"
              value={propertyTitle}
              onChange={(e) => setPropertyTitle(e.target.value)}
              placeholder="Godrej Reserve Kandivali · 3BHK"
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
              placeholder="B-1904"
              className={CP_INPUT}
            />
          </div>
        </div>
      )
    },
    {
      id: 'asset-owner',
      content: (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2.5">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Owner Name *</label>
              <input
                type="text"
                required
                data-field-label="Owner Name"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="Rajeshwar Menon"
                className={CP_INPUT}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Phone / WhatsApp (+91) *</label>
              <input
                type="tel"
                required
                data-salon-phone="true"
                data-field-label="Owner Phone"
                value={ownerPhone}
                onChange={(e) => setOwnerPhone(e.target.value)}
                placeholder="+91 98200 11223"
                className={`${CP_INPUT} tabular-nums`}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Owner Residency</label>
              <SalonSelect
                value={ownerResidency}
                onValueChange={(val) => {
                  const next = val as 'Resident' | 'NRI';
                  setOwnerResidency(next);
                  if (next === 'NRI' && ownerTimezone === 'IST (UTC+05:30)') {
                    setOwnerTimezone('EST (UTC-05:00)');
                  }
                }}
                className={CP_INPUT}
              >
                <option value="Resident">Resident Indian</option>
                <option value="NRI">NRI / OCI Owner</option>
              </SalonSelect>
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Owner Timezone</label>
              <SalonSelect
                value={ownerTimezone}
                onValueChange={setOwnerTimezone}
                className={CP_INPUT}
              >
                <option value="IST (UTC+05:30)">IST (UTC+05:30)</option>
                <option value="GST (UTC+04:00)">GST (UTC+04:00)</option>
                <option value="SGT (UTC+08:00)">SGT (UTC+08:00)</option>
                <option value="GMT (London)">GMT / BST (London)</option>
                <option value="EST (UTC-05:00)">EST (North America)</option>
              </SalonSelect>
            </div>
          </div>
        </div>
      )
    },
    {
      id: 'asset-custody',
      content: (
        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Key Custody</label>
            <SalonSelect
              value={keyCustodyStatus}
              onValueChange={(val) => setKeyCustodyStatus(val as KeyCustodyStatus)}
              className={CP_INPUT}
            >
              {KEY_CUSTODY_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </SalonSelect>
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Handover Stage</label>
            <SalonSelect
              value={handoverStatus}
              onValueChange={(val) => setHandoverStatus(val as AssetHandoverStatus)}
              className={CP_INPUT}
            >
              {HANDOVER_STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </SalonSelect>
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Mandate Scope</label>
            <SalonSelect
              value={mandateStatus}
              onValueChange={(val) => setMandateStatus(val as AssetMandateStatus)}
              className={CP_INPUT}
            >
              <option value="Handover In Progress">Handover In Progress</option>
              <option value="Ready to Occupy">Ready to Occupy</option>
              <option value="Managed Leasing">Managed Leasing</option>
              <option value="Self-Occupied">Self-Occupied</option>
              <option value="Resale Watch">Resale Watch</option>
            </SalonSelect>
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Mgmt Fee (%)</label>
            <input
              type="number"
              min={0}
              max={50}
              value={managementFeePct}
              onChange={(e) => setManagementFeePct(e.target.value)}
              className={`${CP_INPUT} tabular-nums`}
            />
          </div>
        </div>
      )
    }
  ];

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      <BrokerPagedPanelHeader
        title="Add Managed Asset"
        subtitle="Track NRI owner communication, key vault & handover status"
        onClose={onClose}
      />
      <SalonPagedForm
        blocks={blocks}
        resetKey="create-managed-asset"
        onSubmit={handleSubmit}
        onCancel={onClose}
        submitLabel="Add Asset"
        submittingLabel="Adding"
        isSubmitting={saving}
        submitButtonClassName="bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white"
        footerClassName="!bg-transparent !border-t-0"
      />
    </div>
  );
};

// ── Managed Assets View (supports embedded mode inside BrokerRentalsView) ─────

interface BrokerManagedAssetsViewProps {
  embedded?: boolean;
  assets?: RealEstateManagedAsset[];
  loading?: boolean;
  selectedAssetId?: string | null;
  onInspectAsset?: (asset: RealEstateManagedAsset) => void;
  onCreateAsset?: () => void;
  onRefresh?: () => void;
}

export const BrokerManagedAssetsView: React.FC<BrokerManagedAssetsViewProps> = ({
  embedded = false,
  assets: externalAssets,
  loading: externalLoading,
  selectedAssetId,
  onInspectAsset,
  onCreateAsset,
  onRefresh
}) => {
  const { toast, showToast, clearToast } = useReToast();
  const [localAssets, setLocalAssets] = useState<RealEstateManagedAsset[]>([]);
  const [localLoading, setLocalLoading] = useState(!embedded);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLocalAsset, setSelectedLocalAsset] = useState<RealEstateManagedAsset | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{
    asset: RealEstateManagedAsset;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadLocalAssets = useCallback(async () => {
    if (embedded) return;
    try {
      setLocalLoading(true);
      const res = await apiClient<{ success: boolean; assets: RealEstateManagedAsset[] }>(
        '/api/real-estate/broker/operations/assets'
      );
      if (res?.assets) setLocalAssets(res.assets);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to load managed assets.'), 'error');
    } finally {
      setLocalLoading(false);
    }
  }, [embedded, showToast]);

  useEffect(() => {
    if (!embedded) void loadLocalAssets();
  }, [embedded, loadLocalAssets]);

  useEffect(() => {
    if (embedded) return;
    const handleSync = () => {
      void loadLocalAssets();
    };
    window.addEventListener('tharo:broker_data_updated', handleSync);
    return () => window.removeEventListener('tharo:broker_data_updated', handleSync);
  }, [embedded, loadLocalAssets]);

  const activeAssets = useMemo(() => {
    const base = embedded ? externalAssets || [] : localAssets;
    if (embedded || !searchQuery.trim()) return base;
    const q = searchQuery.toLowerCase();
    return base.filter((a) =>
      `${a.assetCode} ${a.propertyTitle} ${a.unitNumber} ${a.ownerName}`.toLowerCase().includes(q)
    );
  }, [embedded, externalAssets, localAssets, searchQuery]);

  const isLoading = embedded ? Boolean(externalLoading) : localLoading;

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await apiClient(`/api/real-estate/broker/operations/assets/${deleteTarget.asset._id}`, {
        method: 'DELETE'
      });
      showToast(`Removed asset ${deleteTarget.asset.assetCode}.`);
      setDeleteTarget(null);
      setSelectedLocalAsset(null);
      if (embedded && onRefresh) onRefresh();
      else void loadLocalAssets();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to delete managed asset.'), 'error');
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

    if (activeAssets.length === 0) {
      return (
        <div className="flex-1 flex items-center justify-center p-6">
          <ReEmptyState
            icon={<Building2 className="w-5 h-5" />}
            title="No managed assets match filters"
            description="Register a handed-over unit or NRI portfolio property to track key custody, snag clearance, and Leave & License renewals."
            action={
              (embedded ? onCreateAsset : () => setCreateOpen(true)) ? (
                <button
                  type="button"
                  onClick={() => (embedded ? onCreateAsset?.() : setCreateOpen(true))}
                  className="h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
                >
                  + Add Managed Asset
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
              <th className="py-2.5 px-3 text-center">Property &amp; Asset Code</th>
              <th className="hidden @[560px]:table-cell py-2.5 px-3 text-center">
                Owner &amp; Residency
              </th>
              <th className="hidden @[720px]:table-cell py-2.5 px-3 text-center">
                Key Custody
              </th>
              <th className="hidden @[840px]:table-cell py-2.5 px-3 text-center">
                Handover &amp; Mandate
              </th>
              <th className="py-2.5 px-3 text-center">Actions</th>
            </tr>
          </thead>
          <tbody>
            {activeAssets.map((asset) => {
              const isNri = Boolean(asset.nriFlag || asset.ownerType === 'NRI Investor');
              const custody = asset.keyCustody?.status || 'With Office';
              const isSelected = embedded
                ? selectedAssetId === asset._id
                : selectedLocalAsset?._id === asset._id;

              return (
                <tr
                  key={asset._id}
                  onClick={() =>
                    embedded
                      ? onInspectAsset?.(asset)
                      : setSelectedLocalAsset(asset)
                  }
                  className={`cursor-pointer transition ${
                    isSelected
                      ? 'bg-teal-500/[0.08] dark:bg-teal-500/[0.12]'
                      : 'hover:bg-slate-50/80 dark:hover:bg-white/[0.04]'
                  }`}
                >
                  <td className="py-2.5 px-3 text-left align-middle">
                    <div className="font-semibold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                      {asset.propertyTitle}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                      {asset.assetCode} · Unit {asset.unitNumber}
                    </div>
                    <div className="@[720px]:hidden mt-1 space-y-0.5 text-[11px] text-slate-600 dark:text-zinc-300 tabular-nums">
                      <div className="@[560px]:hidden">
                        Owner: {asset.ownerName} {isNri ? '(NRI)' : '(Resident)'}
                      </div>
                      <div>
                        Keys: {custody} · Handover: {asset.handoverStatus || 'Pending Inspection'}
                      </div>
                    </div>
                  </td>

                  <td className="hidden @[560px]:table-cell py-2.5 px-3 text-center align-middle">
                    <div className="font-medium text-slate-900 dark:text-zinc-100 whitespace-normal break-words">
                      {asset.ownerName}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums inline-flex items-center justify-center gap-1 mt-0.5">
                      {isNri && (
                        <span className="px-1.5 py-0.2 rounded-md bg-purple-500/12 text-purple-700 dark:text-purple-300 font-semibold">
                          NRI · {asset.ownerTimezone || 'Global'}
                        </span>
                      )}
                      {!isNri && <span>{asset.ownerPhone}</span>}
                    </div>
                  </td>

                  <td className="hidden @[720px]:table-cell py-2.5 px-3 text-center align-middle">
                    <span
                      className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                        KEY_CUSTODY_BADGE[custody] || KEY_CUSTODY_BADGE['With Office']
                      }`}
                    >
                      {custody}
                    </span>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                      {asset.keyCustody?.keysHeldCount ?? 0} keys ·{' '}
                      {asset.keyCustody?.accessCardsCount ?? 0} fobs
                    </div>
                  </td>

                  <td className="hidden @[840px]:table-cell py-2.5 px-3 text-center align-middle">
                    <div className="font-medium text-slate-800 dark:text-zinc-200">
                      {asset.handoverStatus || 'Pending Inspection'}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                      {asset.resaleOpportunityFlag || asset.mandateStatus === 'Resale Watch'
                        ? 'Resale Watch'
                        : asset.mandateStatus}
                    </div>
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
                            ? onInspectAsset?.(asset)
                            : setSelectedLocalAsset(asset)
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
            placeholder="Search property, unit or owner"
          />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadLocalAssets()}
            aria-label="Refresh assets"
            className="h-8 w-8 rounded-xl border border-slate-200/80 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          <BrokerToolbarPrimaryButton
            icon={<Plus className="w-3.5 h-3.5" />}
            label="Add Asset"
            onClick={() => setCreateOpen(true)}
          />
        </div>
      </BrokerToolbarBar>

      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div className="flex-1 min-w-0 flex flex-col rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-[#14151a]/90 overflow-hidden">
          {renderTable()}
        </div>
        <BrokerSplitInspector
          isOpen={Boolean(selectedLocalAsset) || createOpen}
          panelKey={createOpen ? 'create-asset' : selectedLocalAsset?._id || 'closed'}
          onClose={() => {
            setCreateOpen(false);
            setSelectedLocalAsset(null);
          }}
          ariaLabel="Managed Asset Inspector"
          surface="slate"
          size="standard"
        >
          {createOpen ? (
            <BrokerAssetFormInspector
              onClose={() => setCreateOpen(false)}
              onSaved={() => void loadLocalAssets()}
              showToast={showToast}
            />
          ) : selectedLocalAsset ? (
            <BrokerAssetDetailInspector
              asset={selectedLocalAsset}
              onClose={() => setSelectedLocalAsset(null)}
              onUpdated={(updated) => {
                setLocalAssets((prev) => prev.map((a) => (a._id === updated._id ? updated : a)));
                setSelectedLocalAsset(updated);
              }}
              onDelete={(asset, anchorEl) => setDeleteTarget({ asset, anchorEl })}
              showToast={showToast}
            />
          ) : null}
        </BrokerSplitInspector>
      </div>

      <ReConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Managed Asset?"
        description={
          deleteTarget
            ? `Remove ${deleteTarget.asset.propertyTitle} (${deleteTarget.asset.assetCode}) from portfolio?`
            : ''
        }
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
