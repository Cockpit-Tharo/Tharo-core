'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ListChecks,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Users,
  X
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { RealEstateSubBroker } from '@/types/realEstate';
import { SalonPagedForm, type SalonPagedFormBlock } from '@/components/salon/shared/SalonPagedForm';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import {
  ReConfirmDialog,
  ReEmptyState,
  ReToastBanner,
  useReToast
} from '../shared/RealEstatePrimitives';
import { extractErrorMessage, formatCompactMoney, formatMoney } from '../shared/realEstateUtils';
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
  CP_PRIMARY_BTN
} from './BrokerTahoePrimitives';

export type EnrichedSubBroker = RealEstateSubBroker & {
  payoutStatus?: 'Pending' | 'Released';
  payoutRefNote?: string;
};

const PAYOUT_BADGE: Record<string, string> = {
  Released: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
  Pending: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25'
};

const KYC_BADGE: Record<string, string> = {
  Verified: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
  Pending: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25',
  Flagged: 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25'
};

// ── Sub-Broker Payout & KYC Inspector ─────────────────────────────────────────

export const BrokerSubBrokerDetailInspector: React.FC<{
  subBroker: EnrichedSubBroker;
  onClose: () => void;
  onUpdated: () => void;
  onDelete: (sb: EnrichedSubBroker, anchorEl: HTMLElement | null) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ subBroker, onClose, onUpdated, onDelete, showToast }) => {
  const [defaultSplitPct, setDefaultSplitPct] = useState(
    String(subBroker.defaultSplitPct ?? 50)
  );
  const [kycStatus, setKycStatus] = useState(subBroker.kycStatus || 'Pending');
  const [reraNumber, setReraNumber] = useState(subBroker.reraNumber || '');
  const [panNumber, setPanNumber] = useState(subBroker.panNumber || '');
  const [payoutStatus, setPayoutStatus] = useState<'Pending' | 'Released'>(
    subBroker.payoutStatus || 'Pending'
  );
  const [payoutRefNote, setPayoutRefNote] = useState(subBroker.payoutRefNote || '');
  const [notes, setNotes] = useState(subBroker.notes || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDefaultSplitPct(String(subBroker.defaultSplitPct ?? 50));
    setKycStatus(subBroker.kycStatus || 'Pending');
    setReraNumber(subBroker.reraNumber || '');
    setPanNumber(subBroker.panNumber || '');
    setPayoutStatus(subBroker.payoutStatus || 'Pending');
    setPayoutRefNote(subBroker.payoutRefNote || '');
    setNotes(subBroker.notes || '');
  }, [subBroker]);

  const handleSave = async () => {
    try {
      setSaving(true);
      await apiClient(
        `/api/real-estate/broker/operations/finance/sub-brokers/${subBroker._id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            defaultSplitPct: Number(defaultSplitPct || 50),
            kycStatus,
            reraNumber: reraNumber.trim() || undefined,
            panNumber: panNumber.trim() || undefined,
            payoutStatus,
            payoutRefNote: payoutRefNote.trim(),
            notes: notes.trim() || undefined
          })
        }
      );
      showToast(`Updated Sub-Broker ${subBroker.agencyName} (${payoutStatus}).`);
      onUpdated();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to update sub-broker payout.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
      <div className="px-4 pt-3.5 pb-2.5 flex items-start justify-between gap-2 shrink-0 border-b border-slate-200/70 dark:border-white/10">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 tabular-nums">
            {subBroker.subBrokerCode} · {subBroker.tdsSection || '194H - 5%'}
          </div>
          <h3 className="text-[15px] font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug mt-0.5">
            {subBroker.agencyName}
          </h3>
          <p className="text-xs text-slate-600 dark:text-zinc-400 tabular-nums mt-0.5">
            {subBroker.contactPerson} · {subBroker.phone}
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
        <div className="grid grid-cols-3 gap-2">
          <div className="p-2.5 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10">
            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">Attributed Deals</div>
            <div className="text-sm font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
              {subBroker.stats?.attributedDealsCount || 0}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10">
            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">Gross Share</div>
            <div className="text-sm font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
              {formatCompactMoney(subBroker.stats?.grossShare || 0, 'INR')}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10">
            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">Net Payable</div>
            <div className="text-sm font-bold text-emerald-700 dark:text-emerald-300 tabular-nums mt-0.5">
              {formatCompactMoney(subBroker.stats?.netPayable || 0, 'INR')}
            </div>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 space-y-2.5">
          <div className="font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300" />
            <span>Payout Release &amp; Compliance</span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Payout Status</label>
              <SalonSelect
                value={payoutStatus}
                onValueChange={(val) => setPayoutStatus(val as 'Pending' | 'Released')}
                className={CP_INPUT}
              >
                <option value="Pending">Pending</option>
                <option value="Released">Released</option>
              </SalonSelect>
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Default Split (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={defaultSplitPct}
                onChange={(e) => setDefaultSplitPct(e.target.value)}
                className={`${CP_INPUT} tabular-nums`}
              />
            </div>
          </div>

          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Payout Reference Note (NEFT / UTR / Cheque)</label>
            <input
              type="text"
              value={payoutRefNote}
              onChange={(e) => setPayoutRefNote(e.target.value)}
              placeholder="NEFT-ICIC20268810 · Released after TDS 194H"
              className={CP_INPUT}
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>KYC Status</label>
              <SalonSelect
                value={kycStatus}
                onValueChange={(val) => setKycStatus(val as typeof kycStatus)}
                className={CP_INPUT}
              >
                <option value="Verified">Verified</option>
                <option value="Pending">Pending</option>
                <option value="Flagged">Flagged</option>
              </SalonSelect>
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>PAN Number</label>
              <input
                type="text"
                value={panNumber}
                onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
                placeholder="ABCDE1234F"
                className={`${CP_INPUT} tabular-nums`}
              />
            </div>
          </div>

          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>State RERA Reg No.</label>
            <input
              type="text"
              value={reraNumber}
              onChange={(e) => setReraNumber(e.target.value.toUpperCase())}
              placeholder="A51900012345"
              className={`${CP_INPUT} tabular-nums`}
            />
          </div>

          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Co-broking MOU & GST invoice terms"
              className={CP_INPUT}
            />
          </div>
        </div>
      </div>

      <div className="px-4 py-3 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={(e) => onDelete(subBroker, e.currentTarget)}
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
          <span>{saving ? 'Saving' : 'Save Payout & KYC'}</span>
        </button>
      </div>
    </div>
  );
};

// ── New Sub-Broker Paged Form Inspector ───────────────────────────────────────

export const BrokerSubBrokerFormInspector: React.FC<{
  onClose: () => void;
  onSaved: () => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ onClose, onSaved, showToast }) => {
  const [agencyName, setAgencyName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [reraNumber, setReraNumber] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [defaultSplitPct, setDefaultSplitPct] = useState('50');
  const [tdsSection, setTdsSection] = useState<'194H - 5%' | '194C - 2%' | 'None'>('194H - 5%');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!agencyName.trim() || !contactPerson.trim() || !phone.trim()) {
      showToast('Agency name, contact person, and phone are required.', 'error');
      return;
    }
    try {
      setSaving(true);
      await apiClient('/api/real-estate/broker/operations/finance/sub-brokers', {
        method: 'POST',
        body: JSON.stringify({
          agencyName: agencyName.trim(),
          contactPerson: contactPerson.trim(),
          phone: phone.trim(),
          reraNumber: reraNumber.trim() || undefined,
          panNumber: panNumber.trim().toUpperCase() || undefined,
          tdsSection,
          defaultSplitPct: Number(defaultSplitPct || 50),
          kycStatus: panNumber.trim() ? 'Verified' : 'Pending'
        })
      });
      showToast(`Onboarded co-broker ${agencyName.trim()}.`);
      await onSaved();
      onClose();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to onboard sub-broker.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const blocks: SalonPagedFormBlock[] = [
    {
      id: 'sb-identity',
      content: (
        <div className="space-y-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Partner Agency Name *</label>
            <input
              type="text"
              required
              data-field-label="Agency Name"
              value={agencyName}
              onChange={(e) => setAgencyName(e.target.value)}
              placeholder="Vastu Realtors & Advisory"
              className={CP_INPUT}
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Contact Person *</label>
              <input
                type="text"
                required
                data-field-label="Contact Person"
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                placeholder="Suresh Iyer"
                className={CP_INPUT}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Phone (+91) *</label>
              <input
                type="tel"
                required
                data-salon-phone="true"
                data-field-label="Phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98200 77889"
                className={`${CP_INPUT} tabular-nums`}
              />
            </div>
          </div>
        </div>
      )
    },
    {
      id: 'sb-compliance',
      content: (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2.5">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>State RERA No.</label>
              <input
                type="text"
                value={reraNumber}
                onChange={(e) => setReraNumber(e.target.value.toUpperCase())}
                placeholder="A51900018291"
                className={`${CP_INPUT} tabular-nums`}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>PAN Card No.</label>
              <input
                type="text"
                value={panNumber}
                onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
                placeholder="AAAFV1234L"
                className={`${CP_INPUT} tabular-nums`}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Default Split (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={defaultSplitPct}
                onChange={(e) => setDefaultSplitPct(e.target.value)}
                className={`${CP_INPUT} tabular-nums`}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>TDS Compliance</label>
              <SalonSelect
                value={tdsSection}
                onValueChange={(val) => setTdsSection(val as typeof tdsSection)}
                className={CP_INPUT}
              >
                <option value="194H - 5%">Sec 194H (5%)</option>
                <option value="194C - 2%">Sec 194C (2%)</option>
                <option value="None">Exempt / None</option>
              </SalonSelect>
            </div>
          </div>
        </div>
      )
    }
  ];

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      <BrokerPagedPanelHeader
        title="Add Sub-Broker Partner"
        subtitle="Onboard co-broking partner with RERA & TDS 194H tracking"
        onClose={onClose}
      />
      <SalonPagedForm
        blocks={blocks}
        resetKey="create-sub-broker"
        onSubmit={handleSubmit}
        onCancel={onClose}
        submitLabel="Onboard Partner"
        submittingLabel="Saving"
        isSubmitting={saving}
        submitButtonClassName="bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white"
        footerClassName="!bg-transparent !border-t-0"
      />
    </div>
  );
};

// ── Sub-Brokers Table View (supports embedded mode in BrokerCommissionsView) ──

interface BrokerSubBrokersViewProps {
  embedded?: boolean;
  subBrokers?: EnrichedSubBroker[];
  loading?: boolean;
  selectedSubBrokerId?: string | null;
  onInspectSubBroker?: (sb: EnrichedSubBroker) => void;
  onCreateSubBroker?: () => void;
  onRefresh?: () => void;
}

export const BrokerSubBrokersView: React.FC<BrokerSubBrokersViewProps> = ({
  embedded = false,
  subBrokers: externalSubBrokers,
  loading: externalLoading,
  selectedSubBrokerId,
  onInspectSubBroker,
  onCreateSubBroker
}) => {
  const { toast, showToast, clearToast } = useReToast();
  const [localList, setLocalList] = useState<EnrichedSubBroker[]>([]);
  const [localLoading, setLocalLoading] = useState(!embedded);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLocal, setSelectedLocal] = useState<EnrichedSubBroker | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{
    sb: EnrichedSubBroker;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadLocal = useCallback(async () => {
    if (embedded) return;
    try {
      setLocalLoading(true);
      const res = await apiClient<{ success: boolean; subBrokers: EnrichedSubBroker[] }>(
        '/api/real-estate/broker/operations/finance/sub-brokers'
      );
      if (res?.subBrokers) setLocalList(res.subBrokers);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to load sub-broker ledger.'), 'error');
    } finally {
      setLocalLoading(false);
    }
  }, [embedded, showToast]);

  useEffect(() => {
    if (!embedded) void loadLocal();
  }, [embedded, loadLocal]);

  useEffect(() => {
    if (embedded) return;
    const handleSync = () => {
      void loadLocal();
    };
    window.addEventListener('tharo:broker_data_updated', handleSync);
    return () => window.removeEventListener('tharo:broker_data_updated', handleSync);
  }, [embedded, loadLocal]);

  const list = useMemo(() => {
    const base = embedded ? externalSubBrokers || [] : localList;
    if (embedded || !searchQuery.trim()) return base;
    const q = searchQuery.toLowerCase();
    return base.filter((s) =>
      `${s.agencyName} ${s.contactPerson} ${s.subBrokerCode} ${s.reraNumber || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [embedded, externalSubBrokers, localList, searchQuery]);

  const isLoading = embedded ? Boolean(externalLoading) : localLoading;

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await apiClient(
        `/api/real-estate/broker/operations/finance/sub-brokers/${deleteTarget.sb._id}`,
        { method: 'DELETE' }
      );
      showToast(`Removed ${deleteTarget.sb.agencyName}.`);
      setDeleteTarget(null);
      setSelectedLocal(null);
      void loadLocal();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to remove sub-broker.'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const renderTable = () => {
    if (isLoading) {
      return (
        <div className="p-4 space-y-2.5">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-14 rounded-xl bg-slate-100/70 dark:bg-white/[0.04] animate-pulse"
            />
          ))}
        </div>
      );
    }

    if (list.length === 0) {
      return (
        <div className="flex-1 flex items-center justify-center p-6">
          <ReEmptyState
            icon={<Users className="w-5 h-5" />}
            title="No sub-broker payout partners"
            description="Onboard co-broking Channel Partners with RERA, PAN, and default split % to track TDS 194H deductions and payout releases."
            action={
              <button
                type="button"
                onClick={() =>
                  embedded ? onCreateSubBroker?.() : setCreateOpen(true)
                }
                className="h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
              >
                + Add Sub-Broker
              </button>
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
              <th className="py-2.5 px-3 text-center">Partner Agency &amp; Code</th>
              <th className="hidden @[560px]:table-cell py-2.5 px-3 text-center">
                RERA / PAN &amp; KYC
              </th>
              <th className="hidden @[720px]:table-cell py-2.5 px-3 text-center">
                Attributed &amp; Net Payable (₹)
              </th>
              <th className="hidden @[480px]:table-cell py-2.5 px-3 text-center">
                Payout Status
              </th>
              <th className="py-2.5 px-3 text-center">Actions</th>
            </tr>
          </thead>
          <tbody>
            {list.map((sb) => {
              const payoutSt = sb.payoutStatus || 'Pending';
              const isSelected = embedded
                ? selectedSubBrokerId === sb._id
                : selectedLocal?._id === sb._id;

              return (
                <tr
                  key={sb._id}
                  onClick={() =>
                    embedded ? onInspectSubBroker?.(sb) : setSelectedLocal(sb)
                  }
                  className={`cursor-pointer transition ${
                    isSelected
                      ? 'bg-teal-500/[0.08] dark:bg-teal-500/[0.12]'
                      : 'hover:bg-slate-50/80 dark:hover:bg-white/[0.04]'
                  }`}
                >
                  <td className="py-2.5 px-3 text-left align-middle">
                    <div className="font-semibold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                      {sb.agencyName}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                      {sb.subBrokerCode} · {sb.contactPerson} ({sb.phone})
                    </div>
                    <div className="@[720px]:hidden mt-1 space-y-0.5 text-[11px] text-slate-600 dark:text-zinc-300 tabular-nums">
                      <div>
                        Net Payable: {formatMoney(sb.stats?.netPayable || 0, 'INR')} · {payoutSt}
                      </div>
                    </div>
                  </td>

                  <td className="hidden @[560px]:table-cell py-2.5 px-3 text-center align-middle tabular-nums">
                    <div className="text-slate-800 dark:text-zinc-200 font-medium">
                      {sb.reraNumber || 'RERA Pending'}
                    </div>
                    <div className="mt-0.5">
                      <span
                        className={`inline-block px-1.5 py-0.2 rounded-md border text-[10.5px] font-semibold ${
                          KYC_BADGE[sb.kycStatus] || KYC_BADGE.Pending
                        }`}
                      >
                        KYC: {sb.kycStatus} ({sb.defaultSplitPct}%)
                      </span>
                    </div>
                  </td>

                  <td className="hidden @[720px]:table-cell py-2.5 px-3 text-center align-middle tabular-nums">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {formatMoney(sb.stats?.netPayable || 0, 'INR')}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                      {sb.stats?.attributedDealsCount || 0} deals · TDS:{' '}
                      {formatCompactMoney(sb.stats?.tdsDeducted || 0, 'INR')}
                    </div>
                  </td>

                  <td className="hidden @[480px]:table-cell py-2.5 px-3 text-center align-middle">
                    <span
                      className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                        PAYOUT_BADGE[payoutSt] || PAYOUT_BADGE.Pending
                      }`}
                    >
                      {payoutSt}
                    </span>
                    {sb.payoutRefNote && (
                      <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-0.5 whitespace-normal break-words">
                        {sb.payoutRefNote}
                      </div>
                    )}
                  </td>

                  <td
                    className="py-2.5 px-3 text-center align-middle"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="inline-flex flex-nowrap items-center justify-center gap-1">
                      <BrokerIconButton
                        label="Inspect & Actions"
                        onClick={() =>
                          embedded ? onInspectSubBroker?.(sb) : setSelectedLocal(sb)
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

  if (embedded) return renderTable();

  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden p-4 space-y-3 @container">
      <ReToastBanner toast={toast} onClose={clearToast} />
      <BrokerToolbarBar nowrap>
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <BrokerToolbarSearch
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search agency, contact or RERA no."
          />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadLocal()}
            aria-label="Refresh sub-brokers"
            className="h-8 w-8 rounded-xl border border-slate-200/80 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          <BrokerToolbarPrimaryButton
            icon={<Plus className="w-3.5 h-3.5" />}
            label="Add Sub-Broker"
            onClick={() => setCreateOpen(true)}
          />
        </div>
      </BrokerToolbarBar>

      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div className="flex-1 min-w-0 flex flex-col rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-[#14151a]/90 overflow-hidden">
          {renderTable()}
        </div>
        <BrokerSplitInspector
          isOpen={Boolean(selectedLocal) || createOpen}
          panelKey={createOpen ? 'create-sb' : selectedLocal?._id || 'closed'}
          onClose={() => {
            setCreateOpen(false);
            setSelectedLocal(null);
          }}
          ariaLabel="Sub-Broker Payout Inspector"
          surface="slate"
          size="standard"
        >
          {createOpen ? (
            <BrokerSubBrokerFormInspector
              onClose={() => setCreateOpen(false)}
              onSaved={() => void loadLocal()}
              showToast={showToast}
            />
          ) : selectedLocal ? (
            <BrokerSubBrokerDetailInspector
              subBroker={selectedLocal}
              onClose={() => setSelectedLocal(null)}
              onUpdated={() => {
                void loadLocal();
                setSelectedLocal(null);
              }}
              onDelete={(sb, anchorEl) => setDeleteTarget({ sb, anchorEl })}
              showToast={showToast}
            />
          ) : null}
        </BrokerSplitInspector>
      </div>

      <ReConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove Sub-Broker?"
        description={
          deleteTarget
            ? `Delete ${deleteTarget.sb.agencyName} (${deleteTarget.sb.subBrokerCode})?`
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
