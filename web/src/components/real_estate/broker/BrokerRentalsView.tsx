'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  CheckCircle2,
  Download,
  FileText,
  Globe,
  IndianRupee,
  ListChecks,
  MessageSquare,
  PanelLeftClose,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Wrench,
  X
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import {
  RealEstateLease,
  RealEstateManagedAsset,
  RealEstateSnag
} from '@/types/realEstate';
import { SalonDatePicker } from '@/components/salon/shared/SalonDatePicker';
import { SalonPagedForm, type SalonPagedFormBlock } from '@/components/salon/shared/SalonPagedForm';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import {
  paginateSalonItems,
  useSalonDynamicPageSize
} from '@/components/salon/shared/SalonToolbarPrimitives';
import {
  ReConfirmDialog,
  ReEmptyState,
  ReToastBanner,
  useReToast
} from '../shared/RealEstatePrimitives';
import { exportSafeCsv, extractErrorMessage, formatCompactMoney, formatMoney } from '../shared/realEstateUtils';
import { BrokerPagedPanelHeader } from './BrokerExplorerPagedPanels';
import {
  BrokerAdaptiveFilterDrawer,
  BrokerFilterDisclosureSection,
  BrokerFiltersToggleButton,
  BrokerListPagination,
  BrokerToolbarBar,
  BrokerToolbarOverflowMenu,
  BrokerToolbarPrimaryButton,
  BrokerToolbarSearch,
  useBrokerFilterController
} from './BrokerFilterPrimitives';
import {
  BrokerAssetDetailInspector,
  BrokerAssetFormInspector,
  BrokerManagedAssetsView
} from './BrokerManagedAssetsView';
import {
  BrokerSnagDetailInspector,
  BrokerSnagFormInspector,
  BrokerSnaggingView
} from './BrokerSnaggingView';
import {
  BrokerCrossfade,
  BrokerIconButton,
  BrokerKpiCard,
  BrokerKpiStrip,
  BrokerSegmentedControl,
  BrokerSplitInspector,
  CP_FIELD_CELL,
  CP_INPUT,
  CP_LABEL,
  CP_PRIMARY_BTN,
  CP_SECONDARY_BTN
} from './BrokerTahoePrimitives';

type AssetsLeasesTab = 'assets' | 'snags' | 'leases' | 'renewals';

type ExpiringLeaseItem = RealEstateLease & { daysRemaining: number };

type RentalsInspectorMode =
  | { kind: 'asset_detail'; asset: RealEstateManagedAsset }
  | { kind: 'asset_form' }
  | { kind: 'snag_detail'; snag: RealEstateSnag }
  | { kind: 'snag_form' }
  | { kind: 'lease_detail'; lease: RealEstateLease; renewMode?: boolean }
  | { kind: 'lease_form' }
  | { kind: 'resale_convert'; asset: RealEstateManagedAsset }
  | null;

const RENT_STATUS_BADGE: Record<string, string> = {
  Paid: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
  Pending: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25',
  Overdue: 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25'
};

const LEASE_STATUS_BADGE: Record<string, string> = {
  Active: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
  'Expiring Soon': 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25',
  Vacant: 'bg-slate-500/12 text-slate-700 dark:text-zinc-300 border-slate-500/25',
  Terminated: 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25'
};

const toIsoDateInput = (val?: string) => {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
};

// ── Lease Detail & 11-Month Renewal Escalation Inspector ──────────────────────

const BrokerLeaseDetailInspector: React.FC<{
  lease: RealEstateLease;
  initialRenewMode?: boolean;
  onClose: () => void;
  onUpdated: (lease: RealEstateLease) => void;
  onDelete: (lease: RealEstateLease, anchorEl: HTMLElement | null) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ lease, initialRenewMode = false, onClose, onUpdated, onDelete, showToast }) => {
  const [status, setStatus] = useState<string>(lease.status || 'Active');
  const [rentStatus, setRentStatus] = useState<'Paid' | 'Pending' | 'Overdue'>(
    lease.monthlyRentPaymentStatus || ((lease.arrearsAmount || 0) > 0 ? 'Overdue' : 'Paid')
  );
  const [monthlyRent, setMonthlyRent] = useState(String(lease.monthlyRent || 65000));
  const [securityDeposit, setSecurityDeposit] = useState(
    String(lease.securityDeposit || 200000)
  );
  const [registrationRef, setRegistrationRef] = useState(
    lease.registrationRef || lease.ejariOrRegistrationNumber || ''
  );
  const [lockInMonths, setLockInMonths] = useState(String(lease.lockInMonths ?? 6));
  const [escalationPct, setEscalationPct] = useState(
    String(lease.annualEscalationPercentage ?? 7)
  );
  const [leaseEndDate, setLeaseEndDate] = useState(toIsoDateInput(lease.leaseEndDate));
  const [renewMode, setRenewMode] = useState(initialRenewMode);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setStatus(lease.status || 'Active');
    setRentStatus(
      lease.monthlyRentPaymentStatus || ((lease.arrearsAmount || 0) > 0 ? 'Overdue' : 'Paid')
    );
    setMonthlyRent(String(lease.monthlyRent || 65000));
    setSecurityDeposit(String(lease.securityDeposit || 200000));
    setRegistrationRef(lease.registrationRef || lease.ejariOrRegistrationNumber || '');
    setLockInMonths(String(lease.lockInMonths ?? 6));
    setEscalationPct(String(lease.annualEscalationPercentage ?? 7));
    setLeaseEndDate(toIsoDateInput(lease.leaseEndDate));
    setRenewMode(initialRenewMode);
  }, [lease, initialRenewMode]);

  const escalatedRentPreview = useMemo(() => {
    const base = Number(monthlyRent || 0);
    const pct = Number(escalationPct || 0);
    if (!Number.isFinite(base) || !Number.isFinite(pct)) return base;
    return Math.round(base * (1 + pct / 100));
  }, [monthlyRent, escalationPct]);

  const handleSave = async (applyRenewal = false) => {
    try {
      setSaving(true);
      const nextEnd = applyRenewal
        ? new Date(
            new Date(leaseEndDate || Date.now()).getTime() + 335 * 86400000
          ).toISOString()
        : leaseEndDate || undefined;
      const nextRent = applyRenewal ? escalatedRentPreview : Number(monthlyRent || 0);

      const res = await apiClient<{ success: boolean; lease: RealEstateLease }>(
        `/api/real-estate/broker/operations/leases/${lease._id}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            status: applyRenewal ? 'Active' : status,
            monthlyRentPaymentStatus: rentStatus,
            monthlyRent: nextRent,
            securityDeposit: Number(securityDeposit || 0),
            registrationRef: registrationRef.trim(),
            lockInMonths: Number(lockInMonths || 6),
            annualEscalationPercentage: Number(escalationPct || 7),
            leaseEndDate: nextEnd,
            renewalStatus: applyRenewal ? 'Renewal Signed' : lease.renewalStatus
          })
        }
      );
      if (res?.lease) {
        onUpdated(res.lease);
        showToast(
          applyRenewal
            ? `Renewed ${lease.propertyTitle} Leave & License for 11 months at ${formatMoney(nextRent, 'INR')}/mo.`
            : `Updated lease ${lease.leaseNumber}.`
        );
        setRenewMode(false);
      }
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to update Leave & License record.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleWhatsAppNotice = () => {
    const phoneDigits = (lease.tenantPhone || '').replace(/[^0-9]/g, '');
    const msg = `Namaste ${lease.tenantName}, your Leave & License agreement for ${lease.propertyTitle} (${lease.leaseNumber}) ends on ${new Date(lease.leaseEndDate).toLocaleDateString('en-IN')}. With the ${escalationPct}% annual escalation, proposed 11-month renewal rent is ${formatMoney(escalatedRentPreview, 'INR')}/month.`;
    const base = phoneDigits ? `https://wa.me/${phoneDigits}` : 'https://wa.me/';
    window.open(`${base}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
      <div className="px-4 pt-3.5 pb-2.5 flex items-start justify-between gap-2 shrink-0 border-b border-slate-200/70 dark:border-white/10">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-teal-700 dark:text-teal-300 tabular-nums">
            <span>{lease.leaseNumber}</span>
            <span>·</span>
            <span>Leave &amp; License</span>
          </div>
          <h3 className="text-[15px] font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug mt-0.5">
            {lease.propertyTitle}
          </h3>
          <p className="text-xs text-slate-600 dark:text-zinc-400 tabular-nums mt-0.5">
            Tenant: {lease.tenantName} · Owner: {lease.ownerName}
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
              <label className={CP_LABEL}>Monthly Rent (₹)</label>
              <input
                type="number"
                min={1000}
                value={monthlyRent}
                onChange={(e) => setMonthlyRent(e.target.value)}
                className={`${CP_INPUT} tabular-nums`}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Security Deposit (₹)</label>
              <input
                type="number"
                min={0}
                value={securityDeposit}
                onChange={(e) => setSecurityDeposit(e.target.value)}
                className={`${CP_INPUT} tabular-nums`}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Lease Status</label>
              <SalonSelect value={status} onValueChange={setStatus} className={CP_INPUT}>
                <option value="Active">Active</option>
                <option value="Expiring Soon">Expiring Soon</option>
                <option value="Vacant">Vacant</option>
                <option value="Terminated">Terminated</option>
              </SalonSelect>
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Monthly Rent Status</label>
              <SalonSelect
                value={rentStatus}
                onValueChange={(val) => setRentStatus(val as typeof rentStatus)}
                className={CP_INPUT}
              >
                <option value="Paid">Paid</option>
                <option value="Pending">Pending</option>
                <option value="Overdue">Overdue</option>
              </SalonSelect>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Sub-Registrar L&amp;L Ref</label>
              <input
                type="text"
                value={registrationRef}
                onChange={(e) => setRegistrationRef(e.target.value)}
                placeholder="LL-MUM-2026-4412"
                className={`${CP_INPUT} tabular-nums`}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Lock-In Period (Months)</label>
              <input
                type="number"
                min={0}
                value={lockInMonths}
                onChange={(e) => setLockInMonths(e.target.value)}
                className={`${CP_INPUT} tabular-nums`}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Agreement End Date</label>
              <SalonDatePicker
                value={leaseEndDate}
                onValueChange={setLeaseEndDate}
                className={CP_INPUT}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Annual Escalation (%)</label>
              <input
                type="number"
                min={0}
                max={30}
                value={escalationPct}
                onChange={(e) => setEscalationPct(e.target.value)}
                className={`${CP_INPUT} tabular-nums`}
              />
            </div>
          </div>
        </div>

        {/* 11-Month Escalation & Renewal Generator */}
        <div
          className={`p-3 rounded-xl border space-y-2.5 ${
            renewMode
              ? 'bg-teal-50/90 dark:bg-teal-950/30 border-teal-500/35'
              : 'bg-white/85 dark:bg-white/[0.06] border-slate-200/85 dark:border-white/10'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
              <CalendarClock className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300" />
              <span>11-Month Leave &amp; License Renewal</span>
            </span>
            <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 tabular-nums">
              New Rent: {formatMoney(escalatedRentPreview, 'INR')}/mo
            </span>
          </div>
          <p className="text-[11.5px] text-slate-600 dark:text-zinc-400">
            Applies +{escalationPct || 0}% escalation and extends Leave &amp; License end date by 11 months.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleWhatsAppNotice}
              className={CP_SECONDARY_BTN}
            >
              <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
              <span>Send WhatsApp Renewal Notice</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave(true)}
              className={CP_PRIMARY_BTN}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Execute 11-Month Renewal</span>
            </button>
          </div>
        </div>
      </div>

      <div className="px-4 py-3 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={(e) => onDelete(lease, e.currentTarget)}
          className="h-8 px-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-semibold inline-flex items-center gap-1 hover:bg-rose-500/15 cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Delete</span>
        </button>

        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave(false)}
          className={CP_PRIMARY_BTN}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>{saving ? 'Saving' : 'Save Lease'}</span>
        </button>
      </div>
    </div>
  );
};

// ── New Leave & License Form Inspector ────────────────────────────────────────

const BrokerLeaseFormInspector: React.FC<{
  managedAssets: RealEstateManagedAsset[];
  onClose: () => void;
  onSaved: () => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ managedAssets, onClose, onSaved, showToast }) => {
  const [selectedAssetId, setSelectedAssetId] = useState('');
  const [propertyTitle, setPropertyTitle] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [tenantName, setTenantName] = useState('');
  const [tenantPhone, setTenantPhone] = useState('');
  const [monthlyRent, setMonthlyRent] = useState('75000');
  const [securityDeposit, setSecurityDeposit] = useState('250000');
  const [registrationRef, setRegistrationRef] = useState('');
  const [lockInMonths, setLockInMonths] = useState('6');
  const [escalationPct, setEscalationPct] = useState('7');
  const [leaseStartDate, setLeaseStartDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [leaseEndDate, setLeaseEndDate] = useState(
    new Date(Date.now() + 335 * 86400000).toISOString().slice(0, 10)
  );
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!propertyTitle.trim() || !tenantName.trim() || !ownerName.trim()) {
      showToast('Property, owner, and tenant names are required.', 'error');
      return;
    }
    try {
      setSaving(true);
      await apiClient('/api/real-estate/broker/operations/leases', {
        method: 'POST',
        body: JSON.stringify({
          managedAssetId: selectedAssetId || undefined,
          propertyTitle: propertyTitle.trim(),
          ownerName: ownerName.trim(),
          tenantName: tenantName.trim(),
          tenantPhone: tenantPhone.trim() || '+91 98200 00000',
          monthlyRent: Number(monthlyRent || 65000),
          securityDeposit: Number(securityDeposit || 200000),
          registrationRef: registrationRef.trim() || undefined,
          lockInMonths: Number(lockInMonths || 6),
          annualEscalationPercentage: Number(escalationPct || 7),
          leaseStartDate,
          leaseEndDate
        })
      });
      showToast(`Created Leave & License record for ${propertyTitle.trim()}.`);
      await onSaved();
      onClose();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to create Leave & License record.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const blocks: SalonPagedFormBlock[] = [
    ...(managedAssets.length > 0
      ? [
          {
            id: 'lease-asset',
            content: (
              <div className={CP_FIELD_CELL}>
                <label className={CP_LABEL}>Link Managed Asset (Optional)</label>
                <SalonSelect
                  value={selectedAssetId}
                  onValueChange={(id) => {
                    setSelectedAssetId(id);
                    const hit = managedAssets.find((a) => a._id === id);
                    if (hit) {
                      setPropertyTitle(`${hit.propertyTitle} · ${hit.unitNumber}`);
                      setOwnerName(hit.ownerName);
                    }
                  }}
                  className={CP_INPUT}
                >
                  <option value="">Manual Unit Entry</option>
                  {managedAssets.map((a) => (
                    <option key={a._id} value={a._id}>
                      {a.propertyTitle} ({a.unitNumber}) · {a.ownerName}
                    </option>
                  ))}
                </SalonSelect>
              </div>
            )
          }
        ]
      : []),
    {
      id: 'lease-parties',
      content: (
        <div className="space-y-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Property &amp; Unit Title *</label>
            <input
              type="text"
              required
              data-field-label="Property Title"
              value={propertyTitle}
              onChange={(e) => setPropertyTitle(e.target.value)}
              placeholder="Rustomjee Crown · Flat 2201"
              className={CP_INPUT}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Owner (Licensor) *</label>
              <input
                type="text"
                required
                data-field-label="Owner Name"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className={CP_INPUT}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Tenant (Licensee) *</label>
              <input
                type="text"
                required
                data-field-label="Tenant Name"
                value={tenantName}
                onChange={(e) => setTenantName(e.target.value)}
                className={CP_INPUT}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Tenant Phone</label>
              <input
                type="tel"
                data-salon-phone="true"
                value={tenantPhone}
                onChange={(e) => setTenantPhone(e.target.value)}
                placeholder="+91 98200 11220"
                className={`${CP_INPUT} tabular-nums`}
              />
            </div>
          </div>
        </div>
      )
    },
    {
      id: 'lease-terms',
      content: (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Monthly Rent (₹)</label>
              <input
                type="number"
                min={1000}
                value={monthlyRent}
                onChange={(e) => setMonthlyRent(e.target.value)}
                className={`${CP_INPUT} tabular-nums`}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Deposit (₹)</label>
              <input
                type="number"
                min={0}
                value={securityDeposit}
                onChange={(e) => setSecurityDeposit(e.target.value)}
                className={`${CP_INPUT} tabular-nums`}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Lock-In (Mo)</label>
              <input
                type="number"
                min={0}
                value={lockInMonths}
                onChange={(e) => setLockInMonths(e.target.value)}
                className={`${CP_INPUT} tabular-nums`}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Escalation %</label>
              <input
                type="number"
                min={0}
                max={30}
                value={escalationPct}
                onChange={(e) => setEscalationPct(e.target.value)}
                className={`${CP_INPUT} tabular-nums`}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Start Date</label>
              <SalonDatePicker
                value={leaseStartDate}
                onValueChange={setLeaseStartDate}
                className={CP_INPUT}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>11-Month End Date</label>
              <SalonDatePicker
                value={leaseEndDate}
                onValueChange={setLeaseEndDate}
                className={CP_INPUT}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Sub-Registrar L&amp;L Ref</label>
              <input
                type="text"
                value={registrationRef}
                onChange={(e) => setRegistrationRef(e.target.value)}
                placeholder="LL-2026-991"
                className={`${CP_INPUT} tabular-nums`}
              />
            </div>
          </div>
        </div>
      )
    }
  ];

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      <BrokerPagedPanelHeader
        title="Add Leave & License"
        subtitle="Track India 11-month tenancy, lock-in & Sub-Registrar ref"
        onClose={onClose}
      />
      <SalonPagedForm
        blocks={blocks}
        resetKey="create-leave-license"
        onSubmit={handleSubmit}
        onCancel={onClose}
        submitLabel="Save Lease"
        submittingLabel="Saving"
        isSubmitting={saving}
        submitButtonClassName="bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white"
        footerClassName="!bg-transparent !border-t-0"
      />
    </div>
  );
};

// ── Convert Asset to Resale Lead Inspector ────────────────────────────────────

const BrokerResaleConvertInspector: React.FC<{
  asset: RealEstateManagedAsset;
  onClose: () => void;
  onConverted: () => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ asset, onClose, onConverted, showToast }) => {
  const [targetPrice, setTargetPrice] = useState(
    String(asset.resaleWatch?.targetExitPrice || 28500000)
  );
  const [ownerPhone, setOwnerPhone] = useState(asset.ownerPhone || '');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
      setSaving(true);
      const res = await apiClient<{ success: boolean; deal?: { dealNumber?: string } }>(
        '/api/real-estate/broker/operations/renewals-alerts/convert-resale',
        {
          method: 'POST',
          body: JSON.stringify({
            assetId: asset._id,
            propertyTitle: `${asset.propertyTitle} (${asset.unitNumber})`,
            ownerName: asset.ownerName,
            ownerPhone: ownerPhone.trim() || asset.ownerPhone,
            targetPrice: Number(targetPrice || 28500000)
          })
        }
      );
      showToast(
        `Created Resale Lead & Deal ${res?.deal?.dealNumber || ''} for ${asset.propertyTitle}.`
      );
      await onConverted();
      onClose();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not convert asset to Resale Lead.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const blocks: SalonPagedFormBlock[] = [
    {
      id: 'resale-details',
      content: (
        <div className="space-y-2.5">
          <div className="p-2.5 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10">
            <div className="text-xs font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
              {asset.propertyTitle} · Unit {asset.unitNumber}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">
              Owner: {asset.ownerName}
            </div>
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Expected Resale Asking Price (₹) *</label>
            <input
              type="number"
              required
              min={500000}
              data-field-label="Resale Price"
              value={targetPrice}
              onChange={(e) => setTargetPrice(e.target.value)}
              className={`${CP_INPUT} tabular-nums`}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Owner Phone / WhatsApp (+91)</label>
            <input
              type="tel"
              data-salon-phone="true"
              value={ownerPhone}
              onChange={(e) => setOwnerPhone(e.target.value)}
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
        title="Convert to Resale Lead"
        subtitle="Creates a secondary sale mandate lead & pipeline deal"
        onClose={onClose}
      />
      <SalonPagedForm
        blocks={blocks}
        resetKey={`resale-${asset._id}`}
        onSubmit={handleSubmit}
        onCancel={onClose}
        submitLabel="Launch Resale Mandate"
        submittingLabel="Creating"
        isSubmitting={saving}
        submitButtonClassName="bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white"
        footerClassName="!bg-transparent !border-t-0"
      />
    </div>
  );
};

// ── Main Unified Assets & Leases Workspace (Phase B3) ─────────────────────────

interface BrokerRentalsViewProps {
  showKpiWidgets?: boolean;
}

export const BrokerRentalsView: React.FC<BrokerRentalsViewProps> = ({
  showKpiWidgets = true
}) => {
  const { toast, showToast, clearToast } = useReToast();
  const [activeTab, setActiveTab] = useState<AssetsLeasesTab>('assets');
  const [loading, setLoading] = useState(true);

  const [assets, setAssets] = useState<RealEstateManagedAsset[]>([]);
  const [snags, setSnags] = useState<RealEstateSnag[]>([]);
  const [leases, setLeases] = useState<RealEstateLease[]>([]);
  const [expiringLeases, setExpiringLeases] = useState<ExpiringLeaseItem[]>([]);
  const [resaleAssets, setResaleAssets] = useState<RealEstateManagedAsset[]>([]);
  const [kpis, setKpis] = useState({
    managedPropertiesCount: 0,
    nriOwnersCount: 0,
    openSnagsCount: 0,
    leasesExpiring60dCount: 0
  });

  // Filters & search
  const [searchQuery, setSearchQuery] = useState('');
  const [ownerTypeFilter, setOwnerTypeFilter] = useState<'all' | 'Resident' | 'NRI'>('all');
  const [keyCustodyFilter, setKeyCustodyFilter] = useState<string>('all');
  const [leaseStatusFilter, setLeaseStatusFilter] = useState<string>('all');
  const [snagSeverityFilter, setSnagSeverityFilter] = useState<string>('all');
  const [page, setPage] = useState(1);

  const [openSections, setOpenSections] = useState({
    ownerType: true,
    keyCustody: true,
    leaseStatus: false,
    snagSeverity: false
  });

  const [inspector, setInspector] = useState<RentalsInspectorMode>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: 'asset' | 'snag' | 'lease';
    id: string;
    label: string;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const isInspectorOpen = inspector !== null;
  const filterController = useBrokerFilterController(
    'tharo_broker_assets_filters_open',
    true,
    isInspectorOpen,
    'broker-os-workspace'
  );

  const dynamicPageSize = useSalonDynamicPageSize({
    viewMode: 'table',
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: isInspectorOpen,
    hasKpiRow: showKpiWidgets,
    tableRowHeight: 68,
    gridCardHeight: 205,
    maxGridCols: 3
  });

  const fetchAll = useCallback(
    async (showSpinner = true) => {
      try {
        if (showSpinner) setLoading(true);
        const [assetsRes, snagsRes, leasesRes, renewalsRes] = await Promise.all([
          apiClient<{ success: boolean; assets: RealEstateManagedAsset[] }>(
            '/api/real-estate/broker/operations/assets'
          ),
          apiClient<{ success: boolean; snags: RealEstateSnag[] }>(
            '/api/real-estate/broker/operations/snags'
          ),
          apiClient<{ success: boolean; leases: RealEstateLease[] }>(
            '/api/real-estate/broker/operations/leases'
          ),
          apiClient<{
            success: boolean;
            expiringLeases: ExpiringLeaseItem[];
            resaleAssets: RealEstateManagedAsset[];
            kpis: typeof kpis;
          }>('/api/real-estate/broker/operations/renewals-alerts')
        ]);

        if (assetsRes?.assets) setAssets(assetsRes.assets);
        if (snagsRes?.snags) setSnags(snagsRes.snags);
        if (leasesRes?.leases) setLeases(leasesRes.leases);
        if (renewalsRes?.expiringLeases) setExpiringLeases(renewalsRes.expiringLeases);
        if (renewalsRes?.resaleAssets) setResaleAssets(renewalsRes.resaleAssets);
        if (renewalsRes?.kpis) setKpis(renewalsRes.kpis);
      } catch (err) {
        showToast(extractErrorMessage(err, 'Unable to load post-handover portfolio.'), 'error');
      } finally {
        setLoading(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    void Promise.resolve().then(() => fetchAll(true));
  }, [fetchAll]);

  useEffect(() => {
    const handleSync = () => {
      void fetchAll(false);
    };
    window.addEventListener('tharo:broker_data_updated', handleSync);
    window.addEventListener('tharo:metadata_updated', handleSync);
    window.addEventListener('salon-data-updated', handleSync);
    return () => {
      window.removeEventListener('tharo:broker_data_updated', handleSync);
      window.removeEventListener('tharo:metadata_updated', handleSync);
      window.removeEventListener('salon-data-updated', handleSync);
    };
  }, [fetchAll]);

  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return assets.filter((a) => {
      const isNri = Boolean(a.nriFlag || a.ownerType === 'NRI Investor');
      if (ownerTypeFilter === 'NRI' && !isNri) return false;
      if (ownerTypeFilter === 'Resident' && isNri) return false;
      if (
        keyCustodyFilter !== 'all' &&
        (a.keyCustody?.status || 'With Office') !== keyCustodyFilter
      ) {
        return false;
      }
      if (q) {
        const hay = `${a.assetCode} ${a.propertyTitle} ${a.unitNumber} ${a.ownerName} ${a.ownerPhone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [assets, ownerTypeFilter, keyCustodyFilter, searchQuery]);

  const filteredSnags = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return snags.filter((s) => {
      if (snagSeverityFilter !== 'all' && s.severity !== snagSeverityFilter) return false;
      if (q) {
        const hay = `${s.title} ${s.projectName} ${s.unitNumber} ${s.roomArea || ''} ${s.assignedContractor || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [snags, snagSeverityFilter, searchQuery]);

  const filteredLeases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return leases.filter((l) => {
      if (leaseStatusFilter !== 'all' && l.status !== leaseStatusFilter) return false;
      if (q) {
        const hay = `${l.leaseNumber} ${l.propertyTitle} ${l.tenantName} ${l.ownerName} ${l.registrationRef || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [leases, leaseStatusFilter, searchQuery]);

  const activeListCount = useMemo(() => {
    if (activeTab === 'assets') return filteredAssets.length;
    if (activeTab === 'snags') return filteredSnags.length;
    if (activeTab === 'leases') return filteredLeases.length;
    return expiringLeases.length + resaleAssets.length;
  }, [activeTab, filteredAssets.length, filteredSnags.length, filteredLeases.length, expiringLeases.length, resaleAssets.length]);

  const paginatedAssets = useMemo(
    () => paginateSalonItems(filteredAssets, page, dynamicPageSize).pagedItems,
    [filteredAssets, page, dynamicPageSize]
  );
  const paginatedSnags = useMemo(
    () => paginateSalonItems(filteredSnags, page, dynamicPageSize).pagedItems,
    [filteredSnags, page, dynamicPageSize]
  );
  const paginatedLeases = useMemo(
    () => paginateSalonItems(filteredLeases, page, dynamicPageSize).pagedItems,
    [filteredLeases, page, dynamicPageSize]
  );

  const activeFilterCount =
    (ownerTypeFilter !== 'all' ? 1 : 0) +
    (keyCustodyFilter !== 'all' ? 1 : 0) +
    (leaseStatusFilter !== 'all' ? 1 : 0) +
    (snagSeverityFilter !== 'all' ? 1 : 0);

  const resetFilters = () => {
    setOwnerTypeFilter('all');
    setKeyCustodyFilter('all');
    setLeaseStatusFilter('all');
    setSnagSeverityFilter('all');
    setSearchQuery('');
    setPage(1);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      const endpoint =
        deleteTarget.kind === 'asset'
          ? `/api/real-estate/broker/operations/assets/${deleteTarget.id}`
          : deleteTarget.kind === 'snag'
          ? `/api/real-estate/broker/operations/snags/${deleteTarget.id}`
          : `/api/real-estate/broker/operations/leases/${deleteTarget.id}`;
      await apiClient(endpoint, { method: 'DELETE' });
      showToast(`Deleted ${deleteTarget.label}.`);
      setDeleteTarget(null);
      setInspector(null);
      void fetchAll(false);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to delete record.'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleExportCsv = () => {
    if (activeTab === 'snags') {
      exportSafeCsv(
        'cp-handover-snags.csv',
        ['Project', 'Unit', 'Room', 'Issue', 'Severity', 'Status', 'Contractor'],
        filteredSnags.map((s) => [
          s.projectName,
          s.unitNumber,
          s.roomArea || '',
          s.title,
          s.severity,
          s.status,
          s.assignedContractor || ''
        ])
      );
      showToast(`Exported ${filteredSnags.length} snag tickets.`);
      return;
    }
    if (activeTab === 'leases' || activeTab === 'renewals') {
      exportSafeCsv(
        'cp-leave-and-license-leases.csv',
        [
          'Lease No',
          'Property',
          'Owner',
          'Tenant',
          'Monthly Rent (INR)',
          'Deposit (INR)',
          'End Date',
          'Sub-Registrar Ref',
          'Status',
          'Rent Payment'
        ],
        filteredLeases.map((l) => [
          l.leaseNumber,
          l.propertyTitle,
          l.ownerName,
          l.tenantName,
          l.monthlyRent,
          l.securityDeposit,
          l.leaseEndDate,
          l.registrationRef || '',
          l.status,
          l.monthlyRentPaymentStatus || 'Paid'
        ])
      );
      showToast(`Exported ${filteredLeases.length} Leave & License records.`);
      return;
    }
    exportSafeCsv(
      'cp-managed-assets.csv',
      [
        'Asset Code',
        'Property',
        'Unit',
        'Owner',
        'NRI Owner',
        'Timezone',
        'Key Custody',
        'Handover Status',
        'Mandate'
      ],
      filteredAssets.map((a) => [
        a.assetCode,
        a.propertyTitle,
        a.unitNumber,
        a.ownerName,
        Boolean(a.nriFlag || a.ownerType === 'NRI Investor'),
        a.ownerTimezone || 'IST (UTC+05:30)',
        a.keyCustody?.status || 'With Office',
        a.handoverStatus || 'Pending Inspection',
        a.mandateStatus
      ])
    );
    showToast(`Exported ${filteredAssets.length} managed assets.`);
  };

  const inspectorPanelKey =
    inspector?.kind === 'asset_detail'
      ? `asset-${inspector.asset._id}`
      : inspector?.kind === 'asset_form'
      ? 'asset-form'
      : inspector?.kind === 'snag_detail'
      ? `snag-${inspector.snag._id}`
      : inspector?.kind === 'snag_form'
      ? 'snag-form'
      : inspector?.kind === 'lease_detail'
      ? `lease-${inspector.lease._id}`
      : inspector?.kind === 'lease_form'
      ? 'lease-form'
      : inspector?.kind === 'resale_convert'
      ? `resale-${inspector.asset._id}`
      : 'closed';

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden lg:overflow-hidden lg:flex lg:flex-col px-3 sm:px-5 pt-2.5 sm:pt-3 pb-3 sm:pb-4 space-y-3 lg:space-y-0 scrollbar-none @container">
        <ReToastBanner toast={toast} onClose={clearToast} />

        <BrokerKpiStrip visible={showKpiWidgets} columns={4}>
          <BrokerKpiCard
            label="Managed Properties"
            value={kpis.managedPropertiesCount}
            subtext="Handover & leasing mandate units"
            icon={<Building2 className="w-4 h-4 text-teal-700 dark:text-teal-300" />}
            onClick={() => {
              setOwnerTypeFilter('all');
              setActiveTab('assets');
              setPage(1);
            }}
            isActive={activeTab === 'assets' && ownerTypeFilter === 'all'}
          />
          <BrokerKpiCard
            label="NRI Owners"
            value={kpis.nriOwnersCount}
            subtext="Overseas landlord custody care"
            valueClassName="text-purple-700 dark:text-purple-300"
            icon={<Globe className="w-4 h-4 text-purple-600 dark:text-purple-400" />}
            onClick={() => {
              setOwnerTypeFilter('NRI');
              setActiveTab('assets');
              setPage(1);
            }}
            isActive={ownerTypeFilter === 'NRI'}
          />
          <BrokerKpiCard
            label="Open Snags"
            value={kpis.openSnagsCount}
            subtext="Pending buyer sign-off"
            valueClassName="text-rose-600 dark:text-rose-400"
            icon={<Wrench className="w-4 h-4 text-rose-600 dark:text-rose-400" />}
            onClick={() => {
              setActiveTab('snags');
              setPage(1);
            }}
            isActive={activeTab === 'snags'}
          />
          <BrokerKpiCard
            label="Leases Expiring (60d)"
            value={kpis.leasesExpiring60dCount}
            subtext="11-month renewals & resale watch"
            valueClassName="text-amber-600 dark:text-amber-400"
            icon={<CalendarClock className="w-4 h-4 text-amber-600 dark:text-amber-400" />}
            onClick={() => {
              setActiveTab('renewals');
              setPage(1);
            }}
            isActive={activeTab === 'renewals'}
          />
        </BrokerKpiStrip>

        <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-hidden w-full min-w-0">
          <BrokerAdaptiveFilterDrawer
            mode={filterController.mode}
            isDockedOpen={filterController.isDockedOpen}
            isOverlayOpen={filterController.isOverlayOpen}
            onCloseOverlay={filterController.closeOverlay}
            ariaLabel="Assets and Leases Filters"
          >
            <div className="flex flex-col h-full min-h-0 overflow-hidden">
              <div className="p-3 pb-2 shrink-0 flex items-center justify-between gap-2">
                <h3 className="text-[13.5px] font-semibold tracking-tight text-slate-900 dark:text-white">
                  Filters
                </h3>
                <div className="flex items-center gap-1 shrink-0">
                  {(activeFilterCount > 0 || searchQuery.trim() !== '') && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="text-[11px] font-medium text-teal-700 dark:text-teal-300 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                  {filterController.mode !== 'overlay' && (
                    <button
                      type="button"
                      onClick={filterController.toggleFilters}
                      aria-label="Collapse filters"
                      data-tahoe-tooltip="Collapse Filters"
                      className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <PanelLeftClose className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 pb-3 space-y-2.5 scrollbar-none">
                <BrokerFilterDisclosureSection
                  title="Owner Type"
                  isOpen={openSections.ownerType}
                  onToggle={() =>
                    setOpenSections((p) => ({ ...p, ownerType: !p.ownerType }))
                  }
                  summary={ownerTypeFilter !== 'all' ? ownerTypeFilter : undefined}
                >
                  {(
                    [
                      { value: 'all', label: 'All Owners' },
                      { value: 'Resident', label: 'Resident Owners' },
                      { value: 'NRI', label: 'NRI / OCI Owners' }
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        setOwnerTypeFilter(opt.value);
                        setPage(1);
                      }}
                      className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl text-left text-[12px] transition cursor-pointer ${
                        ownerTypeFilter === opt.value
                          ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                          : 'text-slate-700 dark:text-zinc-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </BrokerFilterDisclosureSection>

                <BrokerFilterDisclosureSection
                  title="Key Custody"
                  isOpen={openSections.keyCustody}
                  onToggle={() =>
                    setOpenSections((p) => ({ ...p, keyCustody: !p.keyCustody }))
                  }
                  summary={keyCustodyFilter !== 'all' ? keyCustodyFilter : undefined}
                >
                  {['all', 'With Office', 'With Owner', 'With Tenant'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => {
                        setKeyCustodyFilter(st);
                        setPage(1);
                      }}
                      className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl text-left text-[12px] transition cursor-pointer ${
                        keyCustodyFilter === st
                          ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                          : 'text-slate-700 dark:text-zinc-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      {st === 'all' ? 'All Key States' : st}
                    </button>
                  ))}
                </BrokerFilterDisclosureSection>

                <BrokerFilterDisclosureSection
                  title="Lease Status"
                  isOpen={openSections.leaseStatus}
                  onToggle={() =>
                    setOpenSections((p) => ({ ...p, leaseStatus: !p.leaseStatus }))
                  }
                  summary={leaseStatusFilter !== 'all' ? leaseStatusFilter : undefined}
                >
                  {['all', 'Active', 'Expiring Soon', 'Vacant', 'Terminated'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => {
                        setLeaseStatusFilter(st);
                        setPage(1);
                      }}
                      className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl text-left text-[12px] transition cursor-pointer ${
                        leaseStatusFilter === st
                          ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                          : 'text-slate-700 dark:text-zinc-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      {st === 'all' ? 'All Leases' : st}
                    </button>
                  ))}
                </BrokerFilterDisclosureSection>

                <BrokerFilterDisclosureSection
                  title="Snag Severity"
                  isOpen={openSections.snagSeverity}
                  onToggle={() =>
                    setOpenSections((p) => ({ ...p, snagSeverity: !p.snagSeverity }))
                  }
                  summary={snagSeverityFilter !== 'all' ? snagSeverityFilter : undefined}
                >
                  {['all', 'Critical', 'Major', 'Minor'].map((sev) => (
                    <button
                      key={sev}
                      type="button"
                      onClick={() => {
                        setSnagSeverityFilter(sev);
                        setPage(1);
                      }}
                      className={`w-full min-h-[30px] px-2.5 py-1.5 rounded-xl text-left text-[12px] transition cursor-pointer ${
                        snagSeverityFilter === sev
                          ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-2xs'
                          : 'text-slate-700 dark:text-zinc-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      {sev === 'all' ? 'All Severities' : sev}
                    </button>
                  ))}
                </BrokerFilterDisclosureSection>
              </div>
            </div>
          </BrokerAdaptiveFilterDrawer>

          <div className="flex-1 min-w-0 w-full @container space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden lg:gap-3">
            <BrokerToolbarBar nowrap compactThreshold={860} className="shrink-0">
              <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
                {!filterController.isInlineDocked && (
                  <BrokerFiltersToggleButton
                    isOpen={filterController.isFilterVisible}
                    activeCount={activeFilterCount}
                    onClick={filterController.toggleFilters}
                  />
                )}
                <BrokerSegmentedControl<AssetsLeasesTab>
                  layoutId="broker-assets-subpage"
                  ariaLabel="Assets and post-handover sections"
                  equalWidth={false}
                  value={activeTab}
                  onChange={(next) => {
                    setActiveTab(next);
                    setPage(1);
                  }}
                  options={[
                    { value: 'assets', label: 'Managed Assets' },
                    { value: 'snags', label: 'Handover & Snags' },
                    { value: 'leases', label: 'Rentals & Leases' },
                    { value: 'renewals', label: 'Renewals & Resale' }
                  ]}
                />
                <BrokerToolbarSearch
                  value={searchQuery}
                  onChange={(val) => {
                    setSearchQuery(val);
                    setPage(1);
                  }}
                  placeholder="Search asset, NRI owner, snag or tenant"
                  compact={filterController.isSearchCompact}
                />
              </div>

              <div className="flex items-center gap-2 shrink-0 ml-auto">
                {activeTab !== 'renewals' && (
                  <BrokerListPagination
                    page={page}
                    totalItems={activeListCount}
                    pageSize={dynamicPageSize}
                    onPageChange={setPage}
                  />
                )}

                <BrokerToolbarOverflowMenu
                  items={[
                    {
                      id: 'refresh-rentals',
                      label: 'Refresh Portfolio',
                      icon: <RefreshCw className="w-3.5 h-3.5" />,
                      onClick: () => void fetchAll(true)
                    },
                    {
                      id: 'export-rentals',
                      label: 'Export View CSV',
                      icon: <Download className="w-3.5 h-3.5" />,
                      onClick: handleExportCsv
                    }
                  ]}
                />

                <BrokerToolbarPrimaryButton
                  icon={<Plus className="w-3.5 h-3.5" />}
                  label={
                    activeTab === 'snags'
                      ? 'Log Snag'
                      : activeTab === 'leases' || activeTab === 'renewals'
                      ? 'Add Lease'
                      : 'Add Asset'
                  }
                  mobileLabel="Add"
                  onClick={() => {
                    if (activeTab === 'snags') setInspector({ kind: 'snag_form' });
                    else if (activeTab === 'leases' || activeTab === 'renewals')
                      setInspector({ kind: 'lease_form' });
                    else setInspector({ kind: 'asset_form' });
                  }}
                />
              </div>
            </BrokerToolbarBar>

            <div className="flex-1 min-h-0 flex flex-col rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-[#14151a]/90 backdrop-blur-xl shadow-2xs overflow-hidden">
              <BrokerCrossfade viewKey={activeTab} className="flex-1 min-h-0 flex flex-col">
                {activeTab === 'assets' && (
                  <BrokerManagedAssetsView
                    embedded
                    assets={paginatedAssets}
                    loading={loading}
                    selectedAssetId={
                      inspector?.kind === 'asset_detail' ? inspector.asset._id : null
                    }
                    onInspectAsset={(asset) =>
                      setInspector({ kind: 'asset_detail', asset })
                    }
                    onCreateAsset={() => setInspector({ kind: 'asset_form' })}
                    onRefresh={() => void fetchAll(false)}
                  />
                )}

                {activeTab === 'snags' && (
                  <BrokerSnaggingView
                    embedded
                    snags={paginatedSnags}
                    managedAssets={assets}
                    loading={loading}
                    selectedSnagId={
                      inspector?.kind === 'snag_detail' ? inspector.snag._id : null
                    }
                    onInspectSnag={(snag) =>
                      setInspector({ kind: 'snag_detail', snag })
                    }
                    onCreateSnag={() => setInspector({ kind: 'snag_form' })}
                    onRefresh={() => void fetchAll(false)}
                  />
                )}

                {activeTab === 'leases' && (
                  loading ? (
                    <div className="p-4 space-y-2.5">
                      {[1, 2, 3, 4].map((n) => (
                        <div
                          key={n}
                          className="h-14 rounded-xl bg-slate-100/70 dark:bg-white/[0.04] animate-pulse"
                        />
                      ))}
                    </div>
                  ) : filteredLeases.length === 0 ? (
                    <div className="flex-1 flex items-center justify-center p-6">
                      <ReEmptyState
                        icon={<FileText className="w-5 h-5" />}
                        title="No Leave & License agreements"
                        description="Create an 11-month residential or commercial tenancy agreement to track Sub-Registrar refs, lock-ins, and monthly rent collection in INR."
                        action={
                          <button
                            type="button"
                            onClick={() => setInspector({ kind: 'lease_form' })}
                            className="h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
                          >
                            + Add Leave &amp; License
                          </button>
                        }
                      />
                    </div>
                  ) : (
                    <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
                      <table
                        data-tahoe-grid-table="true"
                        className="w-full text-xs border-collapse"
                      >
                        <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#191b22]/95 backdrop-blur-md text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
                          <tr>
                            <th className="py-2.5 px-3 text-center">Property &amp; L&amp;L Ref</th>
                            <th className="hidden @[560px]:table-cell py-2.5 px-3 text-center">
                              Tenant &amp; Owner
                            </th>
                            <th className="hidden @[720px]:table-cell py-2.5 px-3 text-center">
                              Rent &amp; Deposit (₹)
                            </th>
                            <th className="hidden @[860px]:table-cell py-2.5 px-3 text-center">
                              Term &amp; Lock-In
                            </th>
                            <th className="hidden @[480px]:table-cell py-2.5 px-3 text-center">
                              Status
                            </th>
                            <th className="py-2.5 px-3 text-center">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {paginatedLeases.map((lease) => {
                            const rentPay =
                              lease.monthlyRentPaymentStatus ||
                              ((lease.arrearsAmount || 0) > 0 ? 'Overdue' : 'Paid');
                            const isSelected =
                              inspector?.kind === 'lease_detail' &&
                              inspector.lease._id === lease._id;

                            return (
                              <tr
                                key={lease._id}
                                onClick={() =>
                                  setInspector({ kind: 'lease_detail', lease })
                                }
                                className={`cursor-pointer transition ${
                                  isSelected
                                    ? 'bg-teal-500/[0.08] dark:bg-teal-500/[0.12]'
                                    : 'hover:bg-slate-50/80 dark:hover:bg-white/[0.04]'
                                }`}
                              >
                                <td className="py-2.5 px-3 text-left align-middle">
                                  <div className="font-semibold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                                    {lease.propertyTitle}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                                    {lease.leaseNumber}
                                    {lease.registrationRef
                                      ? ` · L&L ${lease.registrationRef}`
                                      : ''}
                                  </div>
                                  <div className="@[720px]:hidden mt-1 space-y-0.5 text-[11px] text-slate-600 dark:text-zinc-300 tabular-nums">
                                    <div className="@[560px]:hidden">
                                      Tenant: {lease.tenantName} · Owner: {lease.ownerName}
                                    </div>
                                    <div>
                                      Rent: {formatMoney(lease.monthlyRent, 'INR')}/mo · {rentPay}
                                    </div>
                                  </div>
                                </td>

                                <td className="hidden @[560px]:table-cell py-2.5 px-3 text-center align-middle">
                                  <div className="font-medium text-slate-900 dark:text-zinc-100 whitespace-normal break-words">
                                    {lease.tenantName}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                                    Owner: {lease.ownerName}
                                  </div>
                                </td>

                                <td className="hidden @[720px]:table-cell py-2.5 px-3 text-center align-middle tabular-nums">
                                  <div className="font-semibold text-slate-900 dark:text-white">
                                    {formatMoney(lease.monthlyRent, 'INR')}/mo
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                                    Deposit: {formatCompactMoney(lease.securityDeposit, 'INR')}
                                  </div>
                                </td>

                                <td className="hidden @[860px]:table-cell py-2.5 px-3 text-center align-middle tabular-nums">
                                  <div className="text-slate-800 dark:text-zinc-200 font-medium">
                                    Ends {new Date(lease.leaseEndDate).toLocaleDateString('en-IN')}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                                    Lock-in: {lease.lockInMonths ?? 6} mo · +
                                    {lease.annualEscalationPercentage}%/yr
                                  </div>
                                </td>

                                <td className="hidden @[480px]:table-cell py-2.5 px-3 text-center align-middle">
                                  <div className="flex flex-col items-center gap-1">
                                    <span
                                      className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                                        LEASE_STATUS_BADGE[lease.status] ||
                                        LEASE_STATUS_BADGE.Active
                                      }`}
                                    >
                                      {lease.status}
                                    </span>
                                    <span
                                      className={`inline-block px-2 py-0.5 rounded-md border text-[10.5px] font-semibold ${
                                        RENT_STATUS_BADGE[rentPay] || RENT_STATUS_BADGE.Paid
                                      }`}
                                    >
                                      Rent: {rentPay}
                                    </span>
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
                                        setInspector({ kind: 'lease_detail', lease })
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
                  )
                )}

                {activeTab === 'renewals' && (
                  <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-5">
                    {/* Expiring Leases */}
                    <section className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                          <span>Leave &amp; License Expiring Within 60 Days</span>
                        </h3>
                        <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                          {expiringLeases.length} renewal alerts
                        </span>
                      </div>

                      {expiringLeases.length === 0 ? (
                        <div className="p-4 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] text-xs text-slate-500 dark:text-zinc-400">
                          No tenancies expiring within the next 60 days.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {expiringLeases.map((lease) => (
                            <div
                              key={lease._id}
                              className="p-3.5 rounded-2xl border border-amber-500/25 bg-amber-50/50 dark:bg-amber-950/20 space-y-2.5"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                                    {lease.leaseNumber} ·{' '}
                                    {lease.daysRemaining <= 0
                                      ? 'Expired / Renewal Due'
                                      : `${lease.daysRemaining} days remaining`}
                                  </div>
                                  <div className="text-sm font-semibold text-slate-900 dark:text-white whitespace-normal break-words mt-0.5">
                                    {lease.propertyTitle}
                                  </div>
                                  <div className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5 tabular-nums">
                                    Tenant: {lease.tenantName} · Rent:{' '}
                                    {formatMoney(lease.monthlyRent, 'INR')}/mo
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setInspector({
                                      kind: 'lease_detail',
                                      lease,
                                      renewMode: true
                                    })
                                  }
                                  className={CP_PRIMARY_BTN}
                                >
                                  <CalendarClock className="w-3.5 h-3.5" />
                                  <span>Renew Lease (+{lease.annualEscalationPercentage}%)</span>
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>

                    {/* Resale Opportunity Assets */}
                    <section className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
                          <IndianRupee className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                          <span>Portfolio Assets Flagged for Resale Exit</span>
                        </h3>
                        <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                          {resaleAssets.length} exit opportunities
                        </span>
                      </div>

                      {resaleAssets.length === 0 ? (
                        <div className="p-4 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] text-xs text-slate-500 dark:text-zinc-400">
                          Toggle &ldquo;Flag for Resale Exit&rdquo; inside any Managed Asset inspector to queue secondary sale mandates here.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {resaleAssets.map((asset) => (
                            <div
                              key={asset._id}
                              className="p-3.5 rounded-2xl border border-teal-500/25 bg-teal-50/45 dark:bg-teal-950/20 space-y-2.5"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 tabular-nums">
                                    {asset.assetCode} · Unit {asset.unitNumber}
                                    {(asset.nriFlag || asset.ownerType === 'NRI Investor') &&
                                      ' · NRI Owner'}
                                  </div>
                                  <div className="text-sm font-semibold text-slate-900 dark:text-white whitespace-normal break-words mt-0.5">
                                    {asset.propertyTitle}
                                  </div>
                                  <div className="text-xs text-slate-600 dark:text-zinc-400 mt-0.5">
                                    Owner: {asset.ownerName} ({asset.ownerPhone})
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setInspector({ kind: 'asset_detail', asset })
                                  }
                                  className={CP_SECONDARY_BTN}
                                >
                                  <ListChecks className="w-3.5 h-3.5" />
                                  <span>Inspect Asset</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setInspector({ kind: 'resale_convert', asset })
                                  }
                                  className={CP_PRIMARY_BTN}
                                >
                                  <Sparkles className="w-3.5 h-3.5" />
                                  <span>Convert to Resale Lead</span>
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  </div>
                )}
              </BrokerCrossfade>
            </div>
          </div>

          <BrokerSplitInspector
            isOpen={isInspectorOpen}
            panelKey={inspectorPanelKey}
            onClose={() => setInspector(null)}
            ariaLabel="Assets and Leases Inspector"
            surface="slate"
            size="standard"
          >
            {inspector?.kind === 'asset_detail' && (
              <BrokerAssetDetailInspector
                asset={inspector.asset}
                onClose={() => setInspector(null)}
                onUpdated={(updated) => {
                  setAssets((prev) => prev.map((a) => (a._id === updated._id ? updated : a)));
                  setInspector({ kind: 'asset_detail', asset: updated });
                  void fetchAll(false);
                }}
                onDelete={(asset, anchorEl) =>
                  setDeleteTarget({
                    kind: 'asset',
                    id: asset._id,
                    label: `${asset.propertyTitle} (${asset.assetCode})`,
                    anchorEl
                  })
                }
                onConvertToResale={(asset) =>
                  setInspector({ kind: 'resale_convert', asset })
                }
                showToast={showToast}
              />
            )}

            {inspector?.kind === 'asset_form' && (
              <BrokerAssetFormInspector
                onClose={() => setInspector(null)}
                onSaved={() => fetchAll(false)}
                showToast={showToast}
              />
            )}

            {inspector?.kind === 'snag_detail' && (
              <BrokerSnagDetailInspector
                snag={inspector.snag}
                onClose={() => setInspector(null)}
                onUpdated={(updated) => {
                  setSnags((prev) => prev.map((s) => (s._id === updated._id ? updated : s)));
                  setInspector({ kind: 'snag_detail', snag: updated });
                  void fetchAll(false);
                }}
                onDelete={(snag, anchorEl) =>
                  setDeleteTarget({
                    kind: 'snag',
                    id: snag._id,
                    label: `snag "${snag.title}"`,
                    anchorEl
                  })
                }
                showToast={showToast}
              />
            )}

            {inspector?.kind === 'snag_form' && (
              <BrokerSnagFormInspector
                managedAssets={assets}
                onClose={() => setInspector(null)}
                onSaved={() => fetchAll(false)}
                showToast={showToast}
              />
            )}

            {inspector?.kind === 'lease_detail' && (
              <BrokerLeaseDetailInspector
                lease={inspector.lease}
                initialRenewMode={Boolean(inspector.renewMode)}
                onClose={() => setInspector(null)}
                onUpdated={(updated) => {
                  setLeases((prev) => prev.map((l) => (l._id === updated._id ? updated : l)));
                  setInspector({ kind: 'lease_detail', lease: updated });
                  void fetchAll(false);
                }}
                onDelete={(lease, anchorEl) =>
                  setDeleteTarget({
                    kind: 'lease',
                    id: lease._id,
                    label: `lease ${lease.leaseNumber}`,
                    anchorEl
                  })
                }
                showToast={showToast}
              />
            )}

            {inspector?.kind === 'lease_form' && (
              <BrokerLeaseFormInspector
                managedAssets={assets}
                onClose={() => setInspector(null)}
                onSaved={() => fetchAll(false)}
                showToast={showToast}
              />
            )}

            {inspector?.kind === 'resale_convert' && (
              <BrokerResaleConvertInspector
                asset={inspector.asset}
                onClose={() => setInspector({ kind: 'asset_detail', asset: inspector.asset })}
                onConverted={() => fetchAll(false)}
                showToast={showToast}
              />
            )}
          </BrokerSplitInspector>
        </div>

        <ReConfirmDialog
          open={Boolean(deleteTarget)}
          title="Delete Record?"
          description={
            deleteTarget
              ? `Permanently delete ${deleteTarget.label} from Assets & Leases?`
              : ''
          }
          confirmLabel="Delete"
          destructive
          loading={deleting}
          anchorEl={deleteTarget?.anchorEl || null}
          onConfirm={() => void handleConfirmDelete()}
          onCancel={() => setDeleteTarget(null)}
        />
      </div>
    </MotionConfig>
  );
};
