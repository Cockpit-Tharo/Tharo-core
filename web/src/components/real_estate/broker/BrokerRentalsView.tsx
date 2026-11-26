'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import {
  CheckCircle2,
  Edit3,
  KeyRound,
  ListChecks,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import type { RealEstateLease } from '@/types/realEstate';
import { SalonDatePicker } from '@/components/salon/shared/SalonDatePicker';
import { SalonPagedForm, type SalonPagedFormBlock } from '@/components/salon/shared/SalonPagedForm';
import { ReSelect } from '../shared/ReSelect';
import {
  ReConfirmDialog,
  ReEmptyState,
  ReToastBanner,
  useReToast,
} from '../shared/RealEstatePrimitives';
import { formatCompactMoney } from '../shared/realEstateUtils';
import { BrokerPagedPanelHeader } from './BrokerExplorerPagedPanels';
import {
  BrokerToolbarBar,
  BrokerToolbarPrimaryButton,
  BrokerToolbarSearch,
} from './BrokerFilterPrimitives';
import { BrokerManagedAssetsView } from './BrokerManagedAssetsView';
import { BrokerSnaggingView } from './BrokerSnaggingView';
import {
  BrokerIconButton,
  BrokerKpiCard,
  BrokerKpiStrip,
  BrokerSegmentedControl,
  BrokerSplitInspector,
  CP_FIELD_CELL,
  CP_INPUT,
  CP_LABEL,
  CP_PRIMARY_BTN,
  CP_SECONDARY_BTN,
} from './BrokerTahoePrimitives';

type AssetsTabKey = 'portfolio' | 'snagging' | 'leases';
type LeaseDrawerMode = 'form' | 'renewal' | null;

interface BrokerRentalsViewProps {
  showKpiWidgets?: boolean;
}

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function addMonthsIso(startIso: string, months: number): string {
  const base = startIso ? new Date(startIso) : new Date();
  if (Number.isNaN(base.getTime())) return getTodayIso();
  const next = new Date(base);
  next.setMonth(next.getMonth() + months);
  return next.toISOString().slice(0, 10);
}

function getDaysRemaining(endIso?: string): number | null {
  if (!endIso) return null;
  const end = new Date(endIso);
  if (Number.isNaN(end.getTime())) return null;
  return Math.ceil((end.getTime() - Date.now()) / 86400000);
}

function formatShortDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function getLeaseStatusBadge(status: RealEstateLease['status']): string {
  if (status === 'Active') {
    return 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
  }
  if (status === 'Expiring Soon') {
    return 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300';
  }
  if (status === 'Expired') {
    return 'border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300';
  }
  return 'border-slate-300 dark:border-white/15 bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-zinc-400';
}

export const BrokerRentalsView: React.FC<BrokerRentalsViewProps> = ({
  showKpiWidgets = true,
}) => {
  const { toast, showToast, clearToast } = useReToast();
  const [assetsTab, setAssetsTab] = useState<AssetsTabKey>('portfolio');

  // Leases Tab State
  const [leases, setLeases] = useState<RealEstateLease[]>([]);
  const [loadingLeases, setLoadingLeases] = useState(true);
  const [leaseSearch, setLeaseSearch] = useState('');
  const [leaseStatusFilter, setLeaseStatusFilter] = useState('all');

  // Leases Right Slate Inspector Drawer
  const [drawerMode, setDrawerMode] = useState<LeaseDrawerMode>(null);
  const [editingLease, setEditingLease] = useState<RealEstateLease | null>(null);
  const [renewingLease, setRenewingLease] = useState<RealEstateLease | null>(null);
  const [escalationPct, setEscalationPct] = useState<number>(7);
  const [savingLease, setSavingLease] = useState(false);

  const [leaseForm, setLeaseForm] = useState({
    leaseNumber: '',
    propertyTitle: '',
    tenantName: '',
    tenantPhone: '',
    ownerName: '',
    currency: 'INR' as 'INR' | 'AED',
    monthlyRent: '65000',
    securityDeposit: '200000',
    leaseStartDate: getTodayIso(),
    leaseEndDate: addMonthsIso(getTodayIso(), 11),
    ejariOrRegistrationNumber: '',
    rentPaymentFrequency: 'Monthly' as 'Monthly' | 'Quarterly' | 'Yearly',
    status: 'Active' as RealEstateLease['status'],
    arrearsAmount: '0',
  });

  const [deleteTarget, setDeleteTarget] = useState<{
    lease: RealEstateLease;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchLeases = useCallback(async () => {
    try {
      setLoadingLeases(true);
      const res = await apiClient<{ leases?: RealEstateLease[] }>('/api/real-estate/leases');
      if (res?.leases) {
        setLeases(res.leases);
      }
    } catch {
      showToast('Could not load lease agreements.', 'error');
    } finally {
      setLoadingLeases(false);
    }
  }, [showToast]);

  useEffect(() => {
    void Promise.resolve().then(() => fetchLeases());
  }, [fetchLeases]);

  const closeLeaseDrawer = useCallback(() => {
    setDrawerMode(null);
    setEditingLease(null);
    setRenewingLease(null);
  }, []);

  const openCreateLease = () => {
    const today = getTodayIso();
    setEditingLease(null);
    setRenewingLease(null);
    setLeaseForm({
      leaseNumber: `LS-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
      propertyTitle: '',
      tenantName: '',
      tenantPhone: '',
      ownerName: '',
      currency: 'INR',
      monthlyRent: '65000',
      securityDeposit: '200000',
      leaseStartDate: today,
      leaseEndDate: addMonthsIso(today, 11),
      ejariOrRegistrationNumber: '',
      rentPaymentFrequency: 'Monthly',
      status: 'Active',
      arrearsAmount: '0',
    });
    setDrawerMode('form');
  };

  const openEditLease = (lease: RealEstateLease) => {
    setRenewingLease(null);
    setEditingLease(lease);
    setLeaseForm({
      leaseNumber: lease.leaseNumber || '',
      propertyTitle: lease.propertyTitle || '',
      tenantName: lease.tenantName || '',
      tenantPhone: lease.tenantPhone || '',
      ownerName: lease.ownerName || '',
      currency: lease.currency || 'INR',
      monthlyRent: String(lease.monthlyRent || 0),
      securityDeposit: String(lease.securityDeposit || 0),
      leaseStartDate: (lease.leaseStartDate || getTodayIso()).slice(0, 10),
      leaseEndDate: (lease.leaseEndDate || addMonthsIso(getTodayIso(), 11)).slice(0, 10),
      ejariOrRegistrationNumber: lease.ejariOrRegistrationNumber || '',
      rentPaymentFrequency: lease.rentPaymentFrequency || 'Monthly',
      status: lease.status || 'Active',
      arrearsAmount: String(lease.arrearsAmount || 0),
    });
    setDrawerMode('form');
  };

  const openRenewalDrawer = (lease: RealEstateLease) => {
    setEditingLease(null);
    setRenewingLease(lease);
    setEscalationPct(7);
    setDrawerMode('renewal');
  };

  const handleSaveLease = async () => {
    if (!leaseForm.propertyTitle.trim() || !leaseForm.tenantName.trim() || !leaseForm.ownerName.trim()) {
      showToast('Property, tenant name, and owner name are required.', 'error');
      return;
    }
    try {
      setSavingLease(true);
      const payload = {
        leaseNumber:
          leaseForm.leaseNumber.trim() ||
          `LS-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
        propertyTitle: leaseForm.propertyTitle.trim(),
        tenantName: leaseForm.tenantName.trim(),
        tenantPhone: leaseForm.tenantPhone.trim(),
        ownerName: leaseForm.ownerName.trim(),
        currency: leaseForm.currency,
        monthlyRent: Number(leaseForm.monthlyRent || 0),
        securityDeposit: Number(leaseForm.securityDeposit || 0),
        leaseStartDate: leaseForm.leaseStartDate || getTodayIso(),
        leaseEndDate: leaseForm.leaseEndDate || addMonthsIso(getTodayIso(), 11),
        ejariOrRegistrationNumber: leaseForm.ejariOrRegistrationNumber.trim() || undefined,
        rentPaymentFrequency: leaseForm.rentPaymentFrequency,
        status: leaseForm.status,
        arrearsAmount: Number(leaseForm.arrearsAmount || 0),
        nextRentDueDate: addMonthsIso(getTodayIso(), 1),
      };

      if (editingLease) {
        await apiClient(`/api/real-estate/leases/${editingLease._id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast(`Updated lease ${payload.leaseNumber}.`);
      } else {
        await apiClient('/api/real-estate/leases', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast(`Created lease ${payload.leaseNumber}.`);
      }
      closeLeaseDrawer();
      await fetchLeases();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save lease agreement.', 'error');
    } finally {
      setSavingLease(false);
    }
  };

  const handleApplyRenewal = async () => {
    if (!renewingLease) return;
    const escalatedRent = Math.round((renewingLease.monthlyRent || 0) * (1 + escalationPct / 100));
    const currentEnd = (renewingLease.leaseEndDate || getTodayIso()).slice(0, 10);
    const extendedEnd = addMonthsIso(currentEnd, 11);

    try {
      setSavingLease(true);
      const res = await apiClient<{ success: boolean; lease: RealEstateLease }>(
        `/api/real-estate/leases/${renewingLease._id}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            monthlyRent: escalatedRent,
            leaseEndDate: extendedEnd,
            status: 'Active',
          }),
        }
      );
      if (res?.lease) {
        setLeases((prev) => prev.map((l) => (l._id === res.lease._id ? res.lease : l)));
        setRenewingLease(res.lease);
      } else {
        await fetchLeases();
      }
      showToast(`Renewed ${renewingLease.leaseNumber} with +${escalationPct}% rent escalation.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to apply lease renewal.', 'error');
    } finally {
      setSavingLease(false);
    }
  };

  const sendWhatsAppRenewalNotice = async (lease: RealEstateLease, pct: number = 7) => {
    const revisedRent = Math.round((lease.monthlyRent || 0) * (1 + pct / 100));
    const formattedRevised = formatCompactMoney(revisedRent, lease.currency || 'INR');
    const msg = `Dear ${lease.tenantName}, your Leave & License agreement (${lease.leaseNumber}) for ${lease.propertyTitle} is due for renewal${lease.leaseEndDate ? ` on ${formatShortDate(lease.leaseEndDate)}` : ''}. The revised rent with +${pct}% escalation is ${formattedRevised}/month. Kindly confirm to prepare the extension draft.`;
    try {
      const res = await apiClient<{ dispatchedLive?: boolean }>('/api/real-estate/whatsapp/send', {
        method: 'POST',
        body: JSON.stringify({
          clientName: lease.tenantName,
          phone: lease.tenantPhone,
          text: msg,
          sourceTag: 'Rental Escalation Notice',
        }),
      });
      if (!res?.dispatchedLive) {
        window.open(
          `https://wa.me/${(lease.tenantPhone || '').replace(/[^0-9]/g, '')}?text=${encodeURIComponent(msg)}`,
          '_blank'
        );
      } else {
        showToast(`Dispatched renewal notice to ${lease.tenantName}.`);
      }
    } catch {
      window.open(
        `https://wa.me/${(lease.tenantPhone || '').replace(/[^0-9]/g, '')}?text=${encodeURIComponent(msg)}`,
        '_blank'
      );
    }
  };

  const handleDeleteLease = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await apiClient(`/api/real-estate/leases/${deleteTarget.lease._id}`, {
        method: 'DELETE',
      });
      showToast(`Removed lease ${deleteTarget.lease.leaseNumber}.`);
      if (editingLease?._id === deleteTarget.lease._id || renewingLease?._id === deleteTarget.lease._id) {
        closeLeaseDrawer();
      }
      setDeleteTarget(null);
      await fetchLeases();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to remove lease.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const leaseKpis = useMemo(() => {
    let activeCount = 0;
    let expiringCount = 0;
    let rentRollInr = 0;
    let totalArrears = 0;
    for (const l of leases) {
      if (l.status === 'Active') activeCount += 1;
      const daysLeft = getDaysRemaining(l.leaseEndDate);
      if (l.status === 'Expiring Soon' || (daysLeft !== null && daysLeft >= 0 && daysLeft <= 45)) {
        expiringCount += 1;
      }
      if (l.status === 'Active' || l.status === 'Expiring Soon') {
        rentRollInr += l.monthlyRent || 0;
      }
      totalArrears += l.arrearsAmount || 0;
    }
    return { activeCount, expiringCount, rentRollInr, totalArrears };
  }, [leases]);

  const filteredLeases = useMemo(() => {
    const q = leaseSearch.trim().toLowerCase();
    return leases.filter((l) => {
      if (leaseStatusFilter === 'expiring_45d') {
        const days = getDaysRemaining(l.leaseEndDate);
        const isExpiring = l.status === 'Expiring Soon' || (days !== null && days >= 0 && days <= 45);
        if (!isExpiring) return false;
      } else if (leaseStatusFilter !== 'all' && l.status !== leaseStatusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        (l.leaseNumber || '').toLowerCase().includes(q) ||
        (l.propertyTitle || '').toLowerCase().includes(q) ||
        (l.tenantName || '').toLowerCase().includes(q) ||
        (l.ownerName || '').toLowerCase().includes(q) ||
        (l.ejariOrRegistrationNumber || '').toLowerCase().includes(q)
      );
    });
  }, [leases, leaseSearch, leaseStatusFilter]);

  const leaseFormBlocks: SalonPagedFormBlock[] = [
    {
      id: 'lease-property',
      content: (
        <div className="space-y-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Property / Unit Title *</label>
            <input
              type="text"
              required
              data-field-label="Property Title"
              value={leaseForm.propertyTitle}
              onChange={(e) => setLeaseForm((p) => ({ ...p, propertyTitle: e.target.value }))}
              placeholder="e.g. Oberoi Woods B-902"
              className={CP_INPUT}
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Lease Number</label>
              <input
                type="text"
                value={leaseForm.leaseNumber}
                onChange={(e) => setLeaseForm((p) => ({ ...p, leaseNumber: e.target.value }))}
                className={CP_INPUT}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Reg. / Ejari Number</label>
              <input
                type="text"
                value={leaseForm.ejariOrRegistrationNumber}
                onChange={(e) =>
                  setLeaseForm((p) => ({ ...p, ejariOrRegistrationNumber: e.target.value }))
                }
                placeholder="REG-MUM-2026"
                className={CP_INPUT}
              />
            </div>
          </div>
        </div>
      ),
    },
    {
      id: 'lease-parties',
      content: (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2.5">
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Tenant Name *</label>
              <input
                type="text"
                required
                data-field-label="Tenant Name"
                value={leaseForm.tenantName}
                onChange={(e) => setLeaseForm((p) => ({ ...p, tenantName: e.target.value }))}
                placeholder="Tenant full name"
                className={CP_INPUT}
              />
            </div>
            <div className={CP_FIELD_CELL}>
              <label className={CP_LABEL}>Tenant WhatsApp</label>
              <input
                type="tel"
                value={leaseForm.tenantPhone}
                onChange={(e) => setLeaseForm((p) => ({ ...p, tenantPhone: e.target.value }))}
                placeholder="+91 98200 00000"
                className={CP_INPUT}
              />
            </div>
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Landlord / Owner Name *</label>
            <input
              type="text"
              required
              data-field-label="Owner Name"
              value={leaseForm.ownerName}
              onChange={(e) => setLeaseForm((p) => ({ ...p, ownerName: e.target.value }))}
              placeholder="Owner full name"
              className={CP_INPUT}
            />
          </div>
        </div>
      ),
    },
    {
      id: 'lease-financials',
      content: (
        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Currency</label>
            <ReSelect
              value={leaseForm.currency}
              onChange={(val) => setLeaseForm((p) => ({ ...p, currency: val as 'INR' | 'AED' }))}
              options={[
                { value: 'INR', label: 'INR (₹)' },
                { value: 'AED', label: 'AED' },
              ]}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Monthly Rent</label>
            <input
              type="number"
              value={leaseForm.monthlyRent}
              onChange={(e) => setLeaseForm((p) => ({ ...p, monthlyRent: e.target.value }))}
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Security Deposit</label>
            <input
              type="number"
              value={leaseForm.securityDeposit}
              onChange={(e) => setLeaseForm((p) => ({ ...p, securityDeposit: e.target.value }))}
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Arrears Due</label>
            <input
              type="number"
              value={leaseForm.arrearsAmount}
              onChange={(e) => setLeaseForm((p) => ({ ...p, arrearsAmount: e.target.value }))}
              className={CP_INPUT}
            />
          </div>
        </div>
      ),
    },
    {
      id: 'lease-dates',
      content: (
        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Lease Start</label>
            <SalonDatePicker
              value={leaseForm.leaseStartDate}
              onValueChange={(val) =>
                setLeaseForm((p) => ({
                  ...p,
                  leaseStartDate: val,
                  leaseEndDate: addMonthsIso(val, 11),
                }))
              }
              className="w-full h-9 px-3 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 dark:bg-white/[0.06] text-xs font-medium"
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Lease Expiry</label>
            <SalonDatePicker
              value={leaseForm.leaseEndDate}
              onValueChange={(val) => setLeaseForm((p) => ({ ...p, leaseEndDate: val }))}
              className="w-full h-9 px-3 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/82 dark:bg-white/[0.06] text-xs font-medium"
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Frequency</label>
            <ReSelect
              value={leaseForm.rentPaymentFrequency}
              onChange={(val) =>
                setLeaseForm((p) => ({
                  ...p,
                  rentPaymentFrequency: val as 'Monthly' | 'Quarterly' | 'Yearly',
                }))
              }
              options={[
                { value: 'Monthly', label: 'Monthly' },
                { value: 'Quarterly', label: 'Quarterly' },
                { value: 'Yearly', label: 'Yearly' },
              ]}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Contract Status</label>
            <ReSelect
              value={leaseForm.status}
              onChange={(val) =>
                setLeaseForm((p) => ({ ...p, status: val as RealEstateLease['status'] }))
              }
              options={[
                { value: 'Active', label: 'Active' },
                { value: 'Expiring Soon', label: 'Expiring Soon' },
                { value: 'Expired', label: 'Expired' },
                { value: 'Terminated', label: 'Terminated' },
              ]}
            />
          </div>
        </div>
      ),
    },
  ];

  const tabSwitcher = (
    <BrokerSegmentedControl<AssetsTabKey>
      layoutId="broker-assets-tab"
      ariaLabel="Assets and leases section"
      equalWidth={false}
      value={assetsTab}
      onChange={setAssetsTab}
      options={[
        { value: 'portfolio', label: 'Portfolio & Keys' },
        { value: 'snagging', label: 'Handover Snags' },
        { value: 'leases', label: '11-Month Leases' },
      ]}
    />
  );

  const renewalCalcRent = renewingLease?.monthlyRent || 0;
  const renewalNewRent = Math.round(renewalCalcRent * (1 + escalationPct / 100));
  const renewalAnnualGain = (renewalNewRent - renewalCalcRent) * 12;

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex-1 flex flex-col min-h-0 overflow-y-auto lg:overflow-hidden px-3 sm:px-5 pt-2.5 sm:pt-3 pb-3 sm:pb-4 @container">
        {assetsTab === 'portfolio' ? (
          <BrokerManagedAssetsView
            showKpiWidgets={showKpiWidgets}
            tabSwitcher={tabSwitcher}
          />
        ) : assetsTab === 'snagging' ? (
          <BrokerSnaggingView showKpiWidgets={showKpiWidgets} tabSwitcher={tabSwitcher} />
        ) : (
          <div className="lg:flex-1 lg:h-full lg:min-h-0 lg:flex lg:flex-col lg:overflow-hidden">
            <ReToastBanner toast={toast} onClose={clearToast} />

            <BrokerKpiStrip visible={showKpiWidgets} columns={4}>
              <BrokerKpiCard
                label="Active Leases"
                value={leaseKpis.activeCount}
                subtext={`${leases.length} total contracts tracked`}
                onClick={() =>
                  setLeaseStatusFilter((prev) => (prev === 'Active' ? 'all' : 'Active'))
                }
                isActive={leaseStatusFilter === 'Active'}
              />
              <BrokerKpiCard
                label="Expiring in 45 Days"
                value={leaseKpis.expiringCount}
                subtext="Ready for renewal outreach"
                valueClassName="text-amber-600 dark:text-amber-400"
                onClick={() =>
                  setLeaseStatusFilter((prev) =>
                    prev === 'expiring_45d' ? 'all' : 'expiring_45d'
                  )
                }
                isActive={leaseStatusFilter === 'expiring_45d'}
              />
              <BrokerKpiCard
                label="Monthly Rent Roll"
                value={formatCompactMoney(leaseKpis.rentRollInr, 'INR')}
                subtext="Combined active recurring rent"
                valueClassName="text-emerald-600 dark:text-emerald-400"
              />
              <BrokerKpiCard
                label="Outstanding Arrears"
                value={formatCompactMoney(leaseKpis.totalArrears, 'INR')}
                subtext="Pending rent receivables"
                valueClassName={
                  leaseKpis.totalArrears > 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-900 dark:text-zinc-100'
                }
              />
            </BrokerKpiStrip>

            <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-hidden w-full min-w-0">
              <div className="flex-1 min-w-0 w-full @container space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden lg:gap-3">
                <BrokerToolbarBar nowrap className="shrink-0">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    {tabSwitcher}
                    <BrokerToolbarSearch
                      value={leaseSearch}
                      onChange={setLeaseSearch}
                      placeholder="Search lease, tenant, owner or unit"
                      surface="toolbar"
                      enableSlashShortcut={false}
                      className="flex-1 min-w-[140px] @[520px]:min-w-[180px] @[760px]:min-w-[210px] max-w-[320px]"
                    />
                  </div>

                  <div className="flex items-center gap-2 shrink-0 ml-auto">
                    <div className="hidden @[680px]:block w-36">
                      <ReSelect
                        value={leaseStatusFilter}
                        onChange={setLeaseStatusFilter}
                        options={[
                          { value: 'all', label: 'All Leases' },
                          { value: 'Active', label: 'Active' },
                          { value: 'Expiring Soon', label: 'Expiring Soon' },
                          { value: 'expiring_45d', label: 'Due in 45d' },
                          { value: 'Expired', label: 'Expired' },
                        ]}
                      />
                    </div>
                    <BrokerIconButton
                      label="Refresh Leases"
                      onClick={() => void fetchLeases()}
                      disabled={loadingLeases}
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${loadingLeases ? 'animate-spin' : ''}`}
                      />
                    </BrokerIconButton>
                    {!(drawerMode === 'form' && !editingLease) && (
                      <BrokerToolbarPrimaryButton
                        icon={<Plus className="w-3.5 h-3.5" />}
                        label="Add Lease"
                        mobileLabel="Add"
                        onClick={openCreateLease}
                      />
                    )}
                  </div>
                </BrokerToolbarBar>

                <div className="flex-1 min-h-0 flex flex-col rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-[#14151a]/90 backdrop-blur-xl shadow-2xs overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-slate-200/70 dark:border-white/[0.06] bg-slate-50/55 dark:bg-white/[0.02] flex items-center justify-between gap-3 shrink-0">
                    <span className="text-[13px] font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                      Leave &amp; License Agreements
                    </span>
                    <span className="text-[11.5px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                      {filteredLeases.length} {filteredLeases.length === 1 ? 'lease' : 'leases'}
                    </span>
                  </div>

                  <div className="flex-1 min-h-0 p-4 overflow-y-auto @container">
                    {filteredLeases.length === 0 ? (
                      <ReEmptyState
                        icon={<KeyRound className="w-5 h-5" />}
                        title="No lease contracts found"
                        description="Add a Leave & License or commercial tenancy contract to track rent, deposits, expiry alerts, and 11-month escalations."
                      />
                    ) : (
                      <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/70 dark:bg-zinc-950/35">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-slate-200/70 dark:border-white/[0.08] text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                              <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                                Property &amp; Lease
                              </th>
                              <th className="hidden @[620px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap">
                                Tenant &amp; Owner
                              </th>
                              <th className="hidden @[440px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap">
                                Monthly Rent
                              </th>
                              <th className="hidden @[760px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap">
                                Expiry Date
                              </th>
                              <th className="hidden @[380px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap">
                                Status
                              </th>
                              <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                                Actions
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredLeases.map((lease) => {
                              const daysLeft = getDaysRemaining(lease.leaseEndDate);
                              const isSelected =
                                (drawerMode === 'renewal' && renewingLease?._id === lease._id) ||
                                (drawerMode === 'form' && editingLease?._id === lease._id);
                              return (
                                <tr
                                  key={lease._id}
                                  className={`border-b border-slate-200/50 dark:border-white/[0.05] last:border-b-0 transition-colors ${
                                    isSelected
                                      ? 'bg-emerald-500/8'
                                      : 'hover:bg-slate-50/90 dark:hover:bg-white/[0.04]'
                                  }`}
                                >
                                  <td className="py-2.5 px-3 text-left align-middle">
                                    <div className="font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                                      {lease.propertyTitle}
                                    </div>
                                    <div className="text-[11.5px] text-slate-500 dark:text-zinc-400 tabular-nums whitespace-normal break-words leading-snug">
                                      {lease.leaseNumber}
                                      {lease.ejariOrRegistrationNumber
                                        ? ` · ${lease.ejariOrRegistrationNumber}`
                                        : ''}
                                    </div>
                                    <div className="@[760px]:hidden mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                                      <span className="@[380px]:hidden">Status: {lease.status}</span>
                                      <span className="@[440px]:hidden">
                                        Rent: {formatCompactMoney(lease.monthlyRent, lease.currency)}/mo
                                      </span>
                                      <span className="@[620px]:hidden">
                                        Tenant: {lease.tenantName}
                                      </span>
                                      <span>Expiry: {formatShortDate(lease.leaseEndDate)}</span>
                                    </div>
                                  </td>
                                  <td className="hidden @[620px]:table-cell py-2.5 px-3 text-center align-middle">
                                    <div className="font-medium text-slate-800 dark:text-zinc-200">
                                      {lease.tenantName}
                                    </div>
                                    <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                                      Owner: {lease.ownerName}
                                    </div>
                                  </td>
                                  <td className="hidden @[440px]:table-cell py-2.5 px-3 text-center align-middle tabular-nums">
                                    <div className="font-semibold text-slate-900 dark:text-zinc-100">
                                      {formatCompactMoney(lease.monthlyRent, lease.currency)}/mo
                                    </div>
                                    <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                                      Dep. {formatCompactMoney(lease.securityDeposit, lease.currency)}
                                    </div>
                                  </td>
                                  <td className="hidden @[760px]:table-cell py-2.5 px-3 text-center align-middle tabular-nums">
                                    <div className="text-slate-800 dark:text-zinc-200">
                                      {formatShortDate(lease.leaseEndDate)}
                                    </div>
                                    {daysLeft !== null && (
                                      <div
                                        className={`text-[11px] font-medium ${
                                          daysLeft <= 45
                                            ? 'text-amber-700 dark:text-amber-300'
                                            : 'text-slate-500 dark:text-zinc-400'
                                        }`}
                                      >
                                        {daysLeft >= 0 ? `${daysLeft}d left` : `${Math.abs(daysLeft)}d overdue`}
                                      </div>
                                    )}
                                  </td>
                                  <td className="hidden @[380px]:table-cell py-2.5 px-3 text-center align-middle">
                                    <span
                                      className={`px-2 py-0.5 rounded-md border text-[11.5px] font-medium ${getLeaseStatusBadge(lease.status)}`}
                                    >
                                      {lease.status}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-3 text-center align-middle">
                                    <div className="inline-flex flex-nowrap items-center justify-center gap-1">
                                      <BrokerIconButton
                                        label="Renewal & Escalation Simulator"
                                        onClick={() => openRenewalDrawer(lease)}
                                      >
                                        <ListChecks className="w-3.5 h-3.5" />
                                      </BrokerIconButton>
                                      <BrokerIconButton
                                        label="Send WhatsApp Renewal Notice"
                                        onClick={() => void sendWhatsAppRenewalNotice(lease, 7)}
                                      >
                                        <Send className="w-3.5 h-3.5" />
                                      </BrokerIconButton>
                                      <BrokerIconButton
                                        label="Edit Lease"
                                        onClick={() => openEditLease(lease)}
                                      >
                                        <Edit3 className="w-3.5 h-3.5" />
                                      </BrokerIconButton>
                                      <BrokerIconButton
                                        label={`Delete lease ${lease.leaseNumber}`}
                                        onClick={(e) =>
                                          setDeleteTarget({ lease, anchorEl: e.currentTarget })
                                        }
                                        className="text-slate-500 hover:text-rose-600 dark:text-zinc-400 dark:hover:text-rose-400"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </BrokerIconButton>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <BrokerSplitInspector
                isOpen={drawerMode !== null}
                panelKey={
                  drawerMode === 'renewal' && renewingLease
                    ? `renew-${renewingLease._id}`
                    : editingLease
                      ? `edit-${editingLease._id}`
                      : 'new-lease'
                }
                onClose={closeLeaseDrawer}
                ariaLabel="Lease Drawer"
                surface="slate"
                size="standard"
              >
                {drawerMode === 'form' && (
                  <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
                    <BrokerPagedPanelHeader
                      title={editingLease ? `Edit ${editingLease.leaseNumber}` : 'New Lease'}
                      subtitle={
                        editingLease
                          ? editingLease.propertyTitle
                          : 'Track Leave & License rent, deposit & renewal dates'
                      }
                      onClose={closeLeaseDrawer}
                    />
                    <SalonPagedForm
                      blocks={leaseFormBlocks}
                      resetKey={editingLease?._id || 'create-lease-form'}
                      onSubmit={handleSaveLease}
                      onCancel={closeLeaseDrawer}
                      submitLabel={editingLease ? 'Save Changes' : 'Create Lease'}
                      submittingLabel="Saving..."
                      isSubmitting={savingLease}
                      submitButtonClassName="bg-emerald-600 hover:bg-emerald-500 text-white"
                      footerClassName="!bg-transparent !border-t-0"
                    />
                  </div>
                )}

                {drawerMode === 'renewal' && renewingLease && (
                  <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
                    <div className="px-4 pt-3.5 pb-2 flex items-start justify-between gap-2 shrink-0">
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                          {renewingLease.leaseNumber}
                        </div>
                        <h3 className="text-[15px] md:text-sm font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                          {renewingLease.propertyTitle}
                        </h3>
                        <p className="text-xs md:text-[11.5px] text-slate-600 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                          Tenant: {renewingLease.tenantName} · Owner: {renewingLease.ownerName}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={closeLeaseDrawer}
                        aria-label="Close panel"
                        className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex-1 min-h-0 px-4 pb-4 overflow-y-auto overscroll-contain space-y-3.5 text-xs">
                      <div className={CP_FIELD_CELL}>
                        <label className={CP_LABEL}>Renewal Escalation (%)</label>
                        <div className="grid grid-cols-4 gap-1.5">
                          {[5, 7, 10, 12].map((pct) => (
                            <button
                              key={pct}
                              type="button"
                              onClick={() => setEscalationPct(pct)}
                              className={`h-8 rounded-xl border text-xs font-semibold transition-colors cursor-pointer tabular-nums ${
                                escalationPct === pct
                                  ? 'bg-white border-emerald-500 text-emerald-700 dark:bg-white/15 dark:text-emerald-300 shadow-2xs'
                                  : 'bg-white/75 border-slate-200/85 text-slate-600 dark:bg-white/[0.06] dark:border-white/10 dark:text-zinc-300'
                              }`}
                            >
                              +{pct}%
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 space-y-2.5 tabular-nums">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-600 dark:text-zinc-400">Current Rent</span>
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {formatCompactMoney(renewalCalcRent, renewingLease.currency)}/mo
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-600 dark:text-zinc-400">
                            Proposed Rent (+{escalationPct}%)
                          </span>
                          <span className="font-bold text-emerald-700 dark:text-emerald-300">
                            {formatCompactMoney(renewalNewRent, renewingLease.currency)}/mo
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-600 dark:text-zinc-400">Annual Owner Gain</span>
                          <span className="font-semibold text-slate-900 dark:text-white">
                            +{formatCompactMoney(renewalAnnualGain, renewingLease.currency)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between pt-1 border-t border-slate-200/70 dark:border-white/10">
                          <span className="text-slate-600 dark:text-zinc-400">
                            Est. Renewal Brokerage (1 mo)
                          </span>
                          <span className="font-bold text-amber-700 dark:text-amber-300">
                            {formatCompactMoney(renewalNewRent, renewingLease.currency)}
                          </span>
                        </div>
                      </div>

                      <div className="p-3 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 space-y-1">
                        <div className="text-[11.5px] font-semibold text-slate-800 dark:text-zinc-200">
                          WhatsApp Draft Preview
                        </div>
                        <p className="text-[11.5px] text-slate-600 dark:text-zinc-300 leading-relaxed">
                          Dear {renewingLease.tenantName}, your Leave &amp; License ({renewingLease.leaseNumber}) for {renewingLease.propertyTitle} is due for renewal
                          {renewingLease.leaseEndDate ? ` on ${formatShortDate(renewingLease.leaseEndDate)}` : ''}. Revised rent with +{escalationPct}% escalation is {formatCompactMoney(renewalNewRent, renewingLease.currency)}/month.
                        </p>
                      </div>

                      <div className="space-y-2 pt-1">
                        <button
                          type="button"
                          disabled={savingLease}
                          onClick={() => void handleApplyRenewal()}
                          className={`${CP_PRIMARY_BTN} w-full`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Apply +{escalationPct}% &amp; Extend 11 Months</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void sendWhatsAppRenewalNotice(renewingLease, escalationPct)}
                          className={`${CP_SECONDARY_BTN} w-full`}
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Send WhatsApp Renewal Notice</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </BrokerSplitInspector>
            </div>

            <ReConfirmDialog
              open={Boolean(deleteTarget)}
              title="Remove Lease Agreement"
              description={
                deleteTarget
                  ? `Delete lease ${deleteTarget.lease.leaseNumber} for ${deleteTarget.lease.propertyTitle}?`
                  : ''
              }
              confirmLabel="Delete Lease"
              destructive
              loading={deleting}
              anchorEl={deleteTarget?.anchorEl || null}
              onConfirm={() => void handleDeleteLease()}
              onCancel={() => setDeleteTarget(null)}
            />
          </div>
        )}
      </div>
    </MotionConfig>
  );
};
