'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Edit3, Plus, RefreshCw, Search, ShieldCheck, Trash2, Users } from 'lucide-react';
import { apiClient } from '@/lib/api';
import type { RealEstateSubBroker } from '@/types/realEstate';
import { ReSelect } from '../shared/ReSelect';
import {
  ReConfirmDialog,
  ReEmptyState,
  ReModal,
  ReToastBanner,
  useReToast
} from '../shared/RealEstatePrimitives';
import {
  BrokerIconButton,
  BrokerKpiCard,
  BrokerKpiStrip,
  CP_CONTENT_SURFACE,
  CP_FIELD_CELL,
  CP_INPUT,
  CP_LABEL,
  CP_PRIMARY_BTN,
  CP_SECONDARY_BTN,
  CP_TABLE_TD,
  CP_TABLE_TH,
} from './BrokerTahoePrimitives';
import { formatCompactMoney, formatMoney } from '../shared/realEstateUtils';

export const BrokerSubBrokersView: React.FC = () => {
  const { toast, showToast, clearToast } = useReToast();
  const [subBrokers, setSubBrokers] = useState<RealEstateSubBroker[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RealEstateSubBroker | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    agencyName: '',
    contactPerson: '',
    phone: '',
    email: '',
    reraNumber: '',
    panNumber: '',
    gstin: '',
    tdsSection: '194H' as '194H' | '194M',
    defaultSplitPct: '50',
    kycStatus: 'Verified' as RealEstateSubBroker['kycStatus']
  });

  const [deleteTarget, setDeleteTarget] = useState<{
    subBroker: RealEstateSubBroker;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchSubBrokers = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiClient<{ success: boolean; subBrokers: RealEstateSubBroker[] }>(
        '/api/real-estate/cp/sub-brokers'
      );
      setSubBrokers(res?.subBrokers || []);
    } catch {
      showToast('Failed to load sub-broker roster.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void Promise.resolve().then(() => fetchSubBrokers());
  }, [fetchSubBrokers]);

  const filtered = useMemo(() => {
    if (!searchQuery.trim()) return subBrokers;
    const q = searchQuery.toLowerCase();
    return subBrokers.filter(
      (s) =>
        s.agencyName.toLowerCase().includes(q) ||
        s.contactPerson.toLowerCase().includes(q) ||
        (s.reraNumber || '').toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q)
    );
  }, [subBrokers, searchQuery]);

  const totals = useMemo(() => {
    return subBrokers.reduce(
      (acc, s) => {
        acc.volume += s.stats?.attributedVolume || 0;
        acc.gross += s.stats?.grossShare || 0;
        acc.net += s.stats?.netPayable || 0;
        if (s.active) acc.activeCount += 1;
        return acc;
      },
      { activeCount: 0, volume: 0, gross: 0, net: 0 }
    );
  }, [subBrokers]);

  const openCreateModal = () => {
    setEditing(null);
    setForm({
      agencyName: '',
      contactPerson: '',
      phone: '',
      email: '',
      reraNumber: '',
      panNumber: '',
      gstin: '',
      tdsSection: '194H',
      defaultSplitPct: '50',
      kycStatus: 'Verified'
    });
    setModalOpen(true);
  };

  const openEditModal = (sb: RealEstateSubBroker) => {
    setEditing(sb);
    setForm({
      agencyName: sb.agencyName,
      contactPerson: sb.contactPerson,
      phone: sb.phone,
      email: sb.email || '',
      reraNumber: sb.reraNumber || '',
      panNumber: sb.panNumber || '',
      gstin: sb.gstin || '',
      tdsSection: sb.tdsSection || '194H',
      defaultSplitPct: String(sb.defaultSplitPct ?? 50),
      kycStatus: sb.kycStatus || 'Verified'
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.agencyName.trim() || !form.contactPerson.trim() || !form.phone.trim()) {
      showToast('Agency name, contact person, and phone are required.', 'error');
      return;
    }
    try {
      setSaving(true);
      const payload = {
        ...form,
        defaultSplitPct: Number(form.defaultSplitPct || 50)
      };
      if (editing) {
        await apiClient(`/api/real-estate/cp/sub-brokers/${editing._id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload)
        });
        showToast(`Updated ${form.agencyName}.`);
      } else {
        await apiClient('/api/real-estate/cp/sub-brokers', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        showToast(`Onboarded ${form.agencyName}.`);
      }
      setModalOpen(false);
      await fetchSubBrokers();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save sub-broker.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await apiClient(`/api/real-estate/cp/sub-brokers/${deleteTarget.subBroker._id}`, {
        method: 'DELETE'
      });
      showToast(`Removed ${deleteTarget.subBroker.agencyName}.`);
      setDeleteTarget(null);
      await fetchSubBrokers();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to remove sub-broker.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <ReToastBanner toast={toast} onClose={clearToast} />

      <BrokerKpiStrip columns={4}>
        <BrokerKpiCard label="Active Sub-Brokers" value={totals.activeCount} />
        <BrokerKpiCard
          label="Attributed Deal Volume"
          value={formatCompactMoney(totals.volume, 'INR')}
        />
        <BrokerKpiCard
          label="Gross Sub-Split Share"
          value={formatCompactMoney(totals.gross, 'INR')}
          valueClassName="text-amber-600 dark:text-amber-400"
        />
        <BrokerKpiCard
          label="Net Payable (Post 5% TDS)"
          value={formatCompactMoney(totals.net, 'INR')}
          valueClassName="text-emerald-600 dark:text-emerald-400"
        />
      </BrokerKpiStrip>

      <div className={`${CP_CONTENT_SURFACE} p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
        <div className="relative w-64">
          <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search agency, RERA or contact..."
            className={`${CP_INPUT} pl-8 pr-3`}
          />
        </div>

        <div className="flex items-center gap-2">
          <BrokerIconButton
            label="Refresh sub-brokers"
            onClick={() => void fetchSubBrokers()}
            disabled={loading}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </BrokerIconButton>
          <button type="button" onClick={openCreateModal} className={CP_PRIMARY_BTN}>
            <Plus className="w-3.5 h-3.5" />
            <span>Add Sub-Broker</span>
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <ReEmptyState
          icon={<Users className="w-5 h-5" />}
          title="No sub-brokers onboarded yet"
          description="Register external RERA sub-brokers to attribute mandate bookings and track Section 194H split payables."
        />
      ) : (
        <div className={`${CP_CONTENT_SURFACE} overflow-x-auto`}>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200/70 dark:border-white/[0.08]">
                <th className={CP_TABLE_TH}>Sub-Broker Agency</th>
                <th className={CP_TABLE_TH}>RERA & KYC</th>
                <th className={CP_TABLE_TH}>Default Split</th>
                <th className={CP_TABLE_TH}>Attributed Deals</th>
                <th className={CP_TABLE_TH}>Net Payable</th>
                <th className={`${CP_TABLE_TH} text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
              {filtered.map((sb) => (
                <tr key={sb._id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                  <td className={CP_TABLE_TD}>
                    <div className="font-semibold text-slate-900 dark:text-zinc-100">{sb.agencyName}</div>
                    <div className="text-[11.5px] text-slate-600 dark:text-zinc-400">
                      {sb.contactPerson} · {sb.phone}
                    </div>
                  </td>
                  <td className={CP_TABLE_TD}>
                    <div className="text-slate-800 dark:text-zinc-200">{sb.reraNumber || 'Pending RERA'}</div>
                    <div className="text-[11.5px] text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3" />
                      {sb.kycStatus} · {sb.tdsSection}
                    </div>
                  </td>
                  <td className={`${CP_TABLE_TD} font-semibold tabular-nums`}>{sb.defaultSplitPct}%</td>
                  <td className={`${CP_TABLE_TD} tabular-nums`}>
                    <div>{sb.stats?.attributedDealsCount || 0} deals</div>
                    <div className="text-[11.5px] text-slate-600 dark:text-zinc-400">
                      {formatCompactMoney(sb.stats?.attributedVolume || 0, 'INR')}
                    </div>
                  </td>
                  <td className={`${CP_TABLE_TD} tabular-nums`}>
                    <div className="font-semibold text-emerald-600 dark:text-emerald-400">
                      {formatMoney(sb.stats?.netPayable || 0, 'INR')}
                    </div>
                    <div className="text-[11.5px] text-slate-600 dark:text-zinc-400">
                      TDS -{formatMoney(sb.stats?.tdsDeducted || 0, 'INR')}
                    </div>
                  </td>
                  <td className={`${CP_TABLE_TD} text-right`}>
                    <div className="inline-flex items-center gap-1.5">
                      <BrokerIconButton
                        label={`Edit ${sb.agencyName}`}
                        onClick={() => openEditModal(sb)}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </BrokerIconButton>
                      <BrokerIconButton
                        label={`Delete ${sb.agencyName}`}
                        onClick={(e) => setDeleteTarget({ subBroker: sb, anchorEl: e.currentTarget })}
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

      <ReModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Sub-Broker · ${editing.agencyName}` : 'Onboard Sub-Broker Partner'}
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className={CP_SECONDARY_BTN}>
              Cancel
            </button>
            <button type="submit" form="cp-subbroker-form" disabled={saving} className={CP_PRIMARY_BTN}>
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Onboard Sub-Broker'}
            </button>
          </>
        }
      >
        <form id="cp-subbroker-form" onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Agency Name</label>
              <input
                type="text"
                required
                value={form.agencyName}
                onChange={(e) => setForm((p) => ({ ...p, agencyName: e.target.value }))}
                className={CP_INPUT}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Contact Person</label>
              <input
                type="text"
                required
                value={form.contactPerson}
                onChange={(e) => setForm((p) => ({ ...p, contactPerson: e.target.value }))}
                className={CP_INPUT}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Phone</label>
              <input
                type="text"
                required
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                className={CP_INPUT}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>RERA Number</label>
              <input
                type="text"
                value={form.reraNumber}
                onChange={(e) => setForm((p) => ({ ...p, reraNumber: e.target.value }))}
                className={CP_INPUT}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Default Commission Split (%)</label>
              <input
                type="number"
                value={form.defaultSplitPct}
                onChange={(e) => setForm((p) => ({ ...p, defaultSplitPct: e.target.value }))}
                className={CP_INPUT}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>KYC Status</label>
              <ReSelect
                value={form.kycStatus}
                onChange={(val) =>
                  setForm((p) => ({ ...p, kycStatus: val as RealEstateSubBroker['kycStatus'] }))
                }
                options={[
                  { value: 'Verified', label: 'Verified' },
                  { value: 'Pending Review', label: 'Pending Review' },
                  { value: 'Suspended', label: 'Suspended' }
                ]}
              />
            </div>
          </div>
        </form>
      </ReModal>

      <ReConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove Sub-Broker"
        description={
          deleteTarget
            ? `Remove ${deleteTarget.subBroker.agencyName} from your Sub-Broker Network?`
            : ''
        }
        confirmLabel="Remove"
        destructive
        loading={deleting}
        anchorEl={deleteTarget?.anchorEl || null}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
