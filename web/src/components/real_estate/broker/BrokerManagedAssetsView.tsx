'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  KeyRound,
  ListChecks,
  Plus,
  Printer,
  RefreshCw,
  Send,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import type { RealEstateManagedAsset } from '@/types/realEstate';
import { SalonPagedForm, type SalonPagedFormBlock } from '@/components/salon/shared/SalonPagedForm';
import { ReSelect } from '../shared/ReSelect';
import {
  ReConfirmDialog,
  ReEmptyState,
  ReToastBanner,
  useReToast,
} from '../shared/RealEstatePrimitives';
import {
  escapeHtml,
  formatCompactMoney,
  formatMoney,
  openPrintableHtml,
} from '../shared/realEstateUtils';
import { BrokerPagedPanelHeader } from './BrokerExplorerPagedPanels';
import {
  BrokerToolbarBar,
  BrokerToolbarPrimaryButton,
  BrokerToolbarSearch,
} from './BrokerFilterPrimitives';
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
  CP_SECONDARY_BTN,
} from './BrokerTahoePrimitives';

type AssetDrawerMode = 'create' | 'manage' | null;
type AssetManageTab = 'overview' | 'rent' | 'tickets' | 'resale';

interface BrokerManagedAssetsViewProps {
  showKpiWidgets?: boolean;
  tabSwitcher?: React.ReactNode;
}

const DEFAULT_CREATE_FORM = {
  propertyTitle: '',
  unitNumber: '',
  projectName: '',
  ownerName: '',
  ownerPhone: '',
  ownerType: 'NRI Investor' as RealEstateManagedAsset['ownerType'],
  mandateStatus: 'Managed Leasing' as RealEstateManagedAsset['mandateStatus'],
  managementFeePct: '8',
  keysHeldCount: '2',
  accessCardsCount: '2',
};

export const BrokerManagedAssetsView: React.FC<BrokerManagedAssetsViewProps> = ({
  showKpiWidgets = true,
  tabSwitcher,
}) => {
  const { toast, showToast, clearToast } = useReToast();
  const [assets, setAssets] = useState<RealEstateManagedAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [kpiFilter, setKpiFilter] = useState<'all' | 'nri' | 'tickets'>('all');

  // Right Matte Slate Inspector State
  const [drawerMode, setDrawerMode] = useState<AssetDrawerMode>(null);
  const [activeAsset, setActiveAsset] = useState<RealEstateManagedAsset | null>(null);
  const [assetTab, setAssetTab] = useState<AssetManageTab>('overview');
  const [savingCreate, setSavingCreate] = useState(false);
  const [busy, setBusy] = useState(false);

  const [createForm, setCreateForm] = useState(DEFAULT_CREATE_FORM);

  // Asset Detail Workspace Fields
  const [monthKey, setMonthKey] = useState('2026-11');
  const [rentDue, setRentDue] = useState('145000');
  const [maintenanceDue, setMaintenanceDue] = useState('12000');
  const [collectedAmount, setCollectedAmount] = useState('145000');

  const [ticketTitle, setTicketTitle] = useState('');
  const [ticketCategory, setTicketCategory] =
    useState<'Plumbing' | 'Electrical' | 'AC & Appliances' | 'Painting & Civil' | 'Society & Common Area'>('Plumbing');
  const [ticketVendor, setTicketVendor] = useState('');
  const [ticketCost, setTicketCost] = useState('');

  const [keysHeld, setKeysHeld] = useState('2');
  const [accessCards, setAccessCards] = useState('2');
  const [parkingStickers, setParkingStickers] = useState('1');
  const [lockerSlot, setLockerSlot] = useState('');
  const [societyNocStatus, setSocietyNocStatus] =
    useState<RealEstateManagedAsset['societyNocStatus']>('Pending Developer NOC');
  const [mandateStatus, setMandateStatus] =
    useState<RealEstateManagedAsset['mandateStatus']>('Managed Leasing');
  const [targetExitPrice, setTargetExitPrice] = useState('');
  const [resaleMandateSigned, setResaleMandateSigned] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<{
    asset: RealEstateManagedAsset;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setMonthKey(new Date().toISOString().slice(0, 7));
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const fetchAssets = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.set('mandateStatus', statusFilter);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      const res = await apiClient<{ success: boolean; assets: RealEstateManagedAsset[] }>(
        `/api/real-estate/cp/managed-assets?${params.toString()}`
      );
      setAssets(res?.assets || []);
    } catch {
      showToast('Failed to load managed owner portfolio.', 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, searchQuery, showToast]);

  useEffect(() => {
    void Promise.resolve().then(() => fetchAssets());
  }, [fetchAssets]);

  const closeDrawer = useCallback(() => {
    setDrawerMode(null);
    setActiveAsset(null);
  }, []);

  const openCreateDrawer = () => {
    setActiveAsset(null);
    setCreateForm(DEFAULT_CREATE_FORM);
    setDrawerMode('create');
  };

  const openManageDrawer = (
    asset: RealEstateManagedAsset,
    initialTab: AssetManageTab = 'overview'
  ) => {
    setActiveAsset(asset);
    setAssetTab(initialTab);
    setKeysHeld(String(asset.keyCustody?.keysHeldCount ?? 2));
    setAccessCards(String(asset.keyCustody?.accessCardsCount ?? 2));
    setParkingStickers(String(asset.keyCustody?.parkingStickersCount ?? 1));
    setLockerSlot(asset.keyCustody?.lockerSlot || '');
    setSocietyNocStatus(asset.societyNocStatus || 'Pending Developer NOC');
    setMandateStatus(asset.mandateStatus || 'Ready to Occupy');
    setTargetExitPrice(
      asset.resaleWatch?.targetExitPrice ? String(asset.resaleWatch.targetExitPrice) : ''
    );
    setResaleMandateSigned(Boolean(asset.resaleWatch?.resaleMandateSigned));
    setDrawerMode('manage');
  };

  const kpis = useMemo(() => {
    let nriCount = 0;
    let monthlyCollected = 0;
    let openTickets = 0;
    for (const a of assets) {
      if (a.ownerType === 'NRI Investor') nriCount += 1;
      const latestRent = (a.rentLedger || [])[0];
      if (latestRent) monthlyCollected += latestRent.collectedAmount || 0;
      openTickets += (a.maintenanceTickets || []).filter((t) => t.status !== 'Completed').length;
    }
    return {
      total: assets.length,
      nriCount,
      monthlyCollected,
      openTickets,
    };
  }, [assets]);

  const visibleAssets = useMemo(() => {
    return assets.filter((a) => {
      if (kpiFilter === 'nri' && a.ownerType !== 'NRI Investor') return false;
      if (
        kpiFilter === 'tickets' &&
        (a.maintenanceTickets || []).filter((t) => t.status !== 'Completed').length === 0
      ) {
        return false;
      }
      return true;
    });
  }, [assets, kpiFilter]);

  const handleCreateAsset = async () => {
    if (
      !createForm.propertyTitle.trim() ||
      !createForm.unitNumber.trim() ||
      !createForm.ownerName.trim()
    ) {
      showToast('Property title, unit number, and owner name are required.', 'error');
      return;
    }
    try {
      setSavingCreate(true);
      await apiClient('/api/real-estate/cp/managed-assets', {
        method: 'POST',
        body: JSON.stringify({
          ...createForm,
          managementFeePct: Number(createForm.managementFeePct || 8),
          keysHeldCount: Number(createForm.keysHeldCount || 2),
          accessCardsCount: Number(createForm.accessCardsCount || 2),
        }),
      });
      showToast(`Added ${createForm.propertyTitle} to managed portfolio.`);
      closeDrawer();
      await fetchAssets();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to create asset.', 'error');
    } finally {
      setSavingCreate(false);
    }
  };

  const handleSaveCustodyAndStatus = async () => {
    if (!activeAsset) return;
    try {
      setBusy(true);
      const res = await apiClient<{ success: boolean; asset: RealEstateManagedAsset }>(
        `/api/real-estate/cp/managed-assets/${activeAsset._id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            mandateStatus,
            societyNocStatus,
            keyCustody: {
              ...activeAsset.keyCustody,
              keysHeldCount: Number(keysHeld || 0),
              accessCardsCount: Number(accessCards || 0),
              parkingStickersCount: Number(parkingStickers || 0),
              lockerSlot,
            },
            resaleWatch: {
              ...activeAsset.resaleWatch,
              targetExitPrice: targetExitPrice ? Number(targetExitPrice) : undefined,
              resaleMandateSigned,
            },
          }),
        }
      );
      setActiveAsset(res.asset);
      setAssets((prev) => prev.map((a) => (a._id === res.asset._id ? res.asset : a)));
      showToast('Asset custody, society NOC, and exit watch updated.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save asset changes.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleLogRent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAsset) return;
    try {
      setBusy(true);
      const res = await apiClient<{ success: boolean; asset: RealEstateManagedAsset }>(
        `/api/real-estate/cp/managed-assets/${activeAsset._id}/rent-ledger`,
        {
          method: 'POST',
          body: JSON.stringify({
            monthKey,
            rentDue: Number(rentDue || 0),
            maintenanceDue: Number(maintenanceDue || 0),
            collectedAmount: Number(collectedAmount || 0),
            status: 'Collected',
          }),
        }
      );
      setActiveAsset(res.asset);
      setAssets((prev) => prev.map((a) => (a._id === res.asset._id ? res.asset : a)));
      showToast(`Logged ${monthKey} rent collection.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to log rent entry.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAddTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAsset || !ticketTitle.trim()) return;
    try {
      setBusy(true);
      const res = await apiClient<{ success: boolean; asset: RealEstateManagedAsset }>(
        `/api/real-estate/cp/managed-assets/${activeAsset._id}/tickets`,
        {
          method: 'POST',
          body: JSON.stringify({
            title: ticketTitle.trim(),
            category: ticketCategory,
            vendorName: ticketVendor.trim() || undefined,
            estimatedCost: Number(ticketCost || 0),
          }),
        }
      );
      setActiveAsset(res.asset);
      setAssets((prev) => prev.map((a) => (a._id === res.asset._id ? res.asset : a)));
      setTicketTitle('');
      setTicketVendor('');
      setTicketCost('');
      showToast('Maintenance ticket created.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to create ticket.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateTicket = async (
    ticketId: string,
    updates: {
      ownerApproved?: boolean;
      status?: 'Open' | 'Awaiting Owner Approval' | 'In Progress' | 'Completed';
    }
  ) => {
    if (!activeAsset) return;
    try {
      setBusy(true);
      const res = await apiClient<{ success: boolean; asset: RealEstateManagedAsset }>(
        `/api/real-estate/cp/managed-assets/${activeAsset._id}/tickets/${ticketId}`,
        {
          method: 'PATCH',
          body: JSON.stringify(updates),
        }
      );
      setActiveAsset(res.asset);
      setAssets((prev) => prev.map((a) => (a._id === res.asset._id ? res.asset : a)));
      showToast('Ticket updated.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update ticket.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handlePrintOwnerStatement = (asset: RealEstateManagedAsset) => {
    const ledgerRows = (asset.rentLedger || [])
      .map(
        (r) =>
          `<tr><td>${escapeHtml(r.monthKey)}</td><td>${escapeHtml(formatMoney(r.collectedAmount, 'INR'))}</td><td>${escapeHtml(
            formatMoney(r.managementFeeDeducted, 'INR')
          )}</td><td><strong>${escapeHtml(formatMoney(r.netOwnerPayout, 'INR'))}</strong></td><td>${escapeHtml(
            r.status
          )}</td></tr>`
      )
      .join('');
    openPrintableHtml(
      `Owner Statement · ${asset.assetCode}`,
      `<div class="doc-shell">
        <div class="doc-header">
          <div>
            <div class="doc-brand">Owner Asset &amp; Rental Statement</div>
            <div class="doc-sub">${escapeHtml(asset.propertyTitle)} (${escapeHtml(asset.assetCode)})</div>
          </div>
          <div style="text-align:right;font-size:12px;">
            <strong>Owner:</strong> ${escapeHtml(asset.ownerName)} (${escapeHtml(asset.ownerType)})<br/>
            <strong>Fee Rate:</strong> ${asset.managementFeePct}%
          </div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          <thead>
            <tr style="border-bottom:1px solid #e5e7eb;text-align:left;">
              <th style="padding:8px 4px;">Month</th>
              <th style="padding:8px 4px;">Collected</th>
              <th style="padding:8px 4px;">Mgmt Fee</th>
              <th style="padding:8px 4px;">Net Owner Payout</th>
              <th style="padding:8px 4px;">Status</th>
            </tr>
          </thead>
          <tbody>${ledgerRows || '<tr><td colspan="5" style="padding:12px 4px;">No rent entries logged yet.</td></tr>'}</tbody>
        </table>
      </div>`
    );
  };

  const handleDeleteAsset = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await apiClient(`/api/real-estate/cp/managed-assets/${deleteTarget.asset._id}`, {
        method: 'DELETE',
      });
      showToast(`Removed asset ${deleteTarget.asset.assetCode}.`);
      if (activeAsset?._id === deleteTarget.asset._id) closeDrawer();
      setDeleteTarget(null);
      await fetchAssets();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete asset.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const createBlocks: SalonPagedFormBlock[] = [
    {
      id: 'asset-title',
      content: (
        <div className={CP_FIELD_CELL}>
          <label className={CP_LABEL}>Property Title *</label>
          <input
            type="text"
            required
            data-field-label="Property Title"
            value={createForm.propertyTitle}
            onChange={(e) => setCreateForm((p) => ({ ...p, propertyTitle: e.target.value }))}
            placeholder="e.g. Crestview Seafront · Unit A-1401"
            className={CP_INPUT}
          />
        </div>
      ),
    },
    {
      id: 'asset-unit-project',
      content: (
        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Unit / Flat No *</label>
            <input
              type="text"
              required
              data-field-label="Unit Number"
              value={createForm.unitNumber}
              onChange={(e) => setCreateForm((p) => ({ ...p, unitNumber: e.target.value }))}
              placeholder="A-1401"
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Management Fee (%)</label>
            <input
              type="number"
              value={createForm.managementFeePct}
              onChange={(e) =>
                setCreateForm((p) => ({ ...p, managementFeePct: e.target.value }))
              }
              className={CP_INPUT}
            />
          </div>
        </div>
      ),
    },
    {
      id: 'asset-owner',
      content: (
        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Owner Name *</label>
            <input
              type="text"
              required
              data-field-label="Owner Name"
              value={createForm.ownerName}
              onChange={(e) => setCreateForm((p) => ({ ...p, ownerName: e.target.value }))}
              placeholder="Full name"
              className={CP_INPUT}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Owner WhatsApp *</label>
            <input
              type="tel"
              required
              data-field-label="Owner WhatsApp"
              value={createForm.ownerPhone}
              onChange={(e) => setCreateForm((p) => ({ ...p, ownerPhone: e.target.value }))}
              placeholder="+91 98200 00000"
              className={CP_INPUT}
            />
          </div>
        </div>
      ),
    },
    {
      id: 'asset-profile',
      content: (
        <div className="grid grid-cols-2 gap-2.5">
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Owner Profile</label>
            <ReSelect
              value={createForm.ownerType}
              onChange={(val) =>
                setCreateForm((p) => ({
                  ...p,
                  ownerType: val as RealEstateManagedAsset['ownerType'],
                }))
              }
              options={[
                { value: 'NRI Investor', label: 'NRI Investor' },
                { value: 'Domestic Investor', label: 'Domestic Investor' },
                { value: 'End-User', label: 'End-User' },
              ]}
            />
          </div>
          <div className={CP_FIELD_CELL}>
            <label className={CP_LABEL}>Initial Status</label>
            <ReSelect
              value={createForm.mandateStatus}
              onChange={(val) =>
                setCreateForm((p) => ({
                  ...p,
                  mandateStatus: val as RealEstateManagedAsset['mandateStatus'],
                }))
              }
              options={[
                { value: 'Handover In Progress', label: 'Handover In Progress' },
                { value: 'Ready to Occupy', label: 'Ready to Occupy' },
                { value: 'Managed Leasing', label: 'Managed Leasing' },
                { value: 'Resale Watch', label: 'Resale Watch' },
              ]}
            />
          </div>
        </div>
      ),
    },
  ];

  const isDrawerOpen = drawerMode !== null;

  return (
    <div className="lg:flex-1 lg:h-full lg:min-h-0 lg:flex lg:flex-col lg:overflow-hidden">
      <ReToastBanner toast={toast} onClose={clearToast} />

      <BrokerKpiStrip visible={showKpiWidgets} columns={4}>
        <BrokerKpiCard
          label="Managed Assets"
          value={kpis.total}
          subtext="Owner keys, NOC & rent accounts"
          onClick={() => setKpiFilter('all')}
          isActive={kpiFilter === 'all'}
        />
        <BrokerKpiCard
          label="NRI Portfolios"
          value={kpis.nriCount}
          subtext="Tap to filter NRI accounts"
          valueClassName="text-indigo-600 dark:text-indigo-400"
          onClick={() => setKpiFilter((prev) => (prev === 'nri' ? 'all' : 'nri'))}
          isActive={kpiFilter === 'nri'}
        />
        <BrokerKpiCard
          label="Monthly Managed Rent"
          value={formatCompactMoney(kpis.monthlyCollected, 'INR')}
          subtext="Latest logged rent collections"
          valueClassName="text-emerald-600 dark:text-emerald-400"
        />
        <BrokerKpiCard
          label="Open Repair Tickets"
          value={kpis.openTickets}
          subtext="Assets needing vendor action"
          valueClassName="text-amber-600 dark:text-amber-400"
          onClick={() => setKpiFilter((prev) => (prev === 'tickets' ? 'all' : 'tickets'))}
          isActive={kpiFilter === 'tickets'}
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
                placeholder="Search owner, unit or asset code"
                surface="toolbar"
                enableSlashShortcut={false}
                className="flex-1 min-w-[140px] @[520px]:min-w-[180px] @[760px]:min-w-[210px] max-w-[320px]"
              />
            </div>

            <div className="flex items-center gap-2 shrink-0 ml-auto">
              <div className="hidden @[640px]:block w-44">
                <ReSelect
                  value={statusFilter}
                  onChange={setStatusFilter}
                  options={[
                    { value: 'all', label: 'All Mandates' },
                    { value: 'Handover In Progress', label: 'Handover In Progress' },
                    { value: 'Ready to Occupy', label: 'Ready to Occupy' },
                    { value: 'Managed Leasing', label: 'Managed Leasing' },
                    { value: 'Resale Watch', label: 'Resale Watch' },
                  ]}
                />
              </div>
              <BrokerIconButton
                label="Refresh Assets"
                onClick={() => void fetchAssets()}
                disabled={loading}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </BrokerIconButton>
              {drawerMode !== 'create' && (
                <BrokerToolbarPrimaryButton
                  icon={<Plus className="w-3.5 h-3.5" />}
                  label="Add Asset"
                  mobileLabel="Add"
                  onClick={openCreateDrawer}
                />
              )}
            </div>
          </BrokerToolbarBar>

          <div className="flex-1 min-h-0 flex flex-col rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-[#14151a]/90 backdrop-blur-xl shadow-2xs overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200/70 dark:border-white/[0.06] bg-slate-50/55 dark:bg-white/[0.02] flex items-center justify-between gap-3 shrink-0">
              <span className="text-[13px] font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                Managed Owner Portfolio &amp; Keys
              </span>
              <span className="text-[11.5px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                {visibleAssets.length} {visibleAssets.length === 1 ? 'asset' : 'assets'}
              </span>
            </div>

            <div className="flex-1 min-h-0 p-4 overflow-y-auto @container">
              {visibleAssets.length === 0 ? (
                <ReEmptyState
                  icon={<Building2 className="w-5 h-5" />}
                  title="No managed owner assets yet"
                  description="Convert any closed deal in Deals or add an owner property to track physical keys, rent payouts, maintenance tickets, and resale watch."
                />
              ) : (
                <div className="grid grid-cols-1 @[640px]:grid-cols-2 gap-3.5 auto-rows-fr">
                  {visibleAssets.map((asset) => {
                    const openTicketCount = (asset.maintenanceTickets || []).filter(
                      (t) => t.status !== 'Completed'
                    ).length;
                    const latestRent = (asset.rentLedger || [])[0];
                    const isActive = activeAsset?._id === asset._id && drawerMode === 'manage';
                    return (
                      <div
                        key={asset._id}
                        className={`h-full rounded-xl border p-3.5 transition-colors flex flex-col justify-between gap-3 text-xs ${
                          isActive
                            ? 'border-emerald-500 bg-emerald-500/8 ring-2 ring-emerald-500/30'
                            : 'border-slate-200/80 dark:border-white/10 bg-white dark:bg-zinc-900/90 hover:border-slate-300 dark:hover:border-white/20'
                        }`}
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-[11.5px] font-medium text-amber-700 dark:text-amber-400 tabular-nums">
                                {asset.assetCode} · {asset.ownerType}
                              </div>
                              <h4 className="text-sm font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug mt-0.5">
                                {asset.propertyTitle}
                              </h4>
                              <p className="text-[11.5px] text-slate-600 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                                Owner: {asset.ownerName} ({asset.ownerPhone})
                              </p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <BrokerIconButton
                                label={`Print owner statement for ${asset.assetCode}`}
                                onClick={() => handlePrintOwnerStatement(asset)}
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </BrokerIconButton>
                              <BrokerIconButton
                                label={`Delete asset ${asset.assetCode}`}
                                onClick={(e) => setDeleteTarget({ asset, anchorEl: e.currentTarget })}
                                className="text-slate-500 hover:text-rose-600 dark:text-zinc-400 dark:hover:text-rose-400"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </BrokerIconButton>
                            </div>
                          </div>

                          <div className="rounded-xl bg-slate-50/90 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.07] grid grid-cols-2 @[420px]:grid-cols-4 gap-2 p-2.5 tabular-nums">
                            <div>
                              <span className="text-[11px] text-slate-500 dark:text-zinc-400 block">
                                Mandate
                              </span>
                              <span className="font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug block">
                                {asset.mandateStatus}
                              </span>
                            </div>
                            <div>
                              <span className="text-[11px] text-slate-500 dark:text-zinc-400 block">
                                Keys / Cards
                              </span>
                              <span className="font-semibold text-slate-900 dark:text-zinc-100">
                                {asset.keyCustody?.keysHeldCount || 0} / {asset.keyCustody?.accessCardsCount || 0}
                              </span>
                            </div>
                            <div>
                              <span className="text-[11px] text-slate-500 dark:text-zinc-400 block">
                                Snagging
                              </span>
                              <span className="font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug block">
                                {asset.snagClearanceStatus}
                              </span>
                            </div>
                            <div>
                              <span className="text-[11px] text-slate-500 dark:text-zinc-400 block">
                                Tickets
                              </span>
                              <span className="font-semibold text-amber-700 dark:text-amber-400">
                                {openTicketCount} open
                              </span>
                            </div>
                          </div>

                          {latestRent && (
                            <div className="text-[11.5px] text-slate-600 dark:text-zinc-300 flex flex-wrap items-center justify-between gap-2 tabular-nums">
                              <span>
                                Latest ({latestRent.monthKey}): {formatMoney(latestRent.collectedAmount, 'INR')}
                              </span>
                              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                Net {formatMoney(latestRent.netOwnerPayout, 'INR')}
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="pt-2.5 border-t border-slate-100 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openManageDrawer(asset, 'overview')}
                              className={CP_SECONDARY_BTN}
                            >
                              <ListChecks className="w-3.5 h-3.5" />
                              <span>Manage</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openManageDrawer(asset, 'rent')}
                              className={CP_SECONDARY_BTN}
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                              <span>Rent Ledger</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openManageDrawer(asset, 'tickets')}
                              className={CP_SECONDARY_BTN}
                            >
                              <Wrench className="w-3.5 h-3.5" />
                              <span className="tabular-nums">Tickets ({openTicketCount})</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Non-Blocking Matte Slate Right Inspector Drawer */}
        <BrokerSplitInspector
          isOpen={isDrawerOpen}
          panelKey={drawerMode === 'manage' && activeAsset ? `asset-${activeAsset._id}` : 'create-asset'}
          onClose={closeDrawer}
          ariaLabel="Managed Asset Inspector"
          surface="slate"
          size="wide"
        >
          {drawerMode === 'create' && (
            <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
              <BrokerPagedPanelHeader
                title="Add Managed Owner Asset"
                subtitle="Track keys custody, monthly rent payouts & tickets"
                onClose={closeDrawer}
              />
              <SalonPagedForm
                blocks={createBlocks}
                resetKey="create-managed-asset"
                onSubmit={handleCreateAsset}
                onCancel={closeDrawer}
                submitLabel="Save Asset"
                submittingLabel="Saving..."
                isSubmitting={savingCreate}
                submitButtonClassName="bg-emerald-600 hover:bg-emerald-500 text-white"
                footerClassName="!bg-transparent !border-t-0"
              />
            </div>
          )}

          {drawerMode === 'manage' && activeAsset && (
            <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="px-4 pt-3.5 pb-2 flex items-start justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                    {activeAsset.assetCode} · {activeAsset.ownerType}
                  </div>
                  <h3 className="text-[15px] md:text-sm font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                    {activeAsset.propertyTitle}
                  </h3>
                  <p className="text-xs md:text-[11.5px] text-slate-600 dark:text-zinc-400 whitespace-normal break-words leading-snug tabular-nums">
                    Owner: {activeAsset.ownerName} · Fee {activeAsset.managementFeePct}%
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeDrawer}
                  aria-label="Close panel"
                  className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="px-4 pb-2.5 shrink-0">
                <BrokerSegmentedControl<AssetManageTab>
                  layoutId="broker-asset-drawer-tab"
                  ariaLabel="Managed asset workspace sections"
                  compact={false}
                  equalWidth={false}
                  value={assetTab}
                  onChange={setAssetTab}
                  options={[
                    { value: 'overview', label: 'Keys' },
                    { value: 'rent', label: 'Rent' },
                    { value: 'tickets', label: 'Tickets' },
                    { value: 'resale', label: 'Exit' },
                  ]}
                />
              </div>

              <div className="flex-1 min-h-0 px-4 pb-4 overflow-y-auto overscroll-contain text-xs space-y-3">
                <BrokerCrossfade viewKey={assetTab}>
                  {assetTab === 'overview' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className={CP_FIELD_CELL}>
                          <label className={CP_LABEL}>Keys Held</label>
                          <input
                            type="number"
                            value={keysHeld}
                            onChange={(e) => setKeysHeld(e.target.value)}
                            className={CP_INPUT}
                          />
                        </div>
                        <div className={CP_FIELD_CELL}>
                          <label className={CP_LABEL}>Access Cards</label>
                          <input
                            type="number"
                            value={accessCards}
                            onChange={(e) => setAccessCards(e.target.value)}
                            className={CP_INPUT}
                          />
                        </div>
                        <div className={CP_FIELD_CELL}>
                          <label className={CP_LABEL}>Parking Stickers</label>
                          <input
                            type="number"
                            value={parkingStickers}
                            onChange={(e) => setParkingStickers(e.target.value)}
                            className={CP_INPUT}
                          />
                        </div>
                        <div className={CP_FIELD_CELL}>
                          <label className={CP_LABEL}>Vault / Locker Slot</label>
                          <input
                            type="text"
                            value={lockerSlot}
                            onChange={(e) => setLockerSlot(e.target.value)}
                            placeholder="Drawer B-4"
                            className={CP_INPUT}
                          />
                        </div>
                      </div>

                      <div className={CP_FIELD_CELL}>
                        <label className={CP_LABEL}>Mandate Lifecycle</label>
                        <ReSelect
                          value={mandateStatus}
                          onChange={(val) =>
                            setMandateStatus(val as RealEstateManagedAsset['mandateStatus'])
                          }
                          options={[
                            { value: 'Handover In Progress', label: 'Handover In Progress' },
                            { value: 'Ready to Occupy', label: 'Ready to Occupy' },
                            { value: 'Managed Leasing', label: 'Managed Leasing' },
                            { value: 'Self-Occupied', label: 'Self-Occupied' },
                            { value: 'Resale Watch', label: 'Resale Watch' },
                          ]}
                        />
                      </div>

                      <div className={CP_FIELD_CELL}>
                        <label className={CP_LABEL}>Society NOC &amp; Conveyance</label>
                        <ReSelect
                          value={societyNocStatus}
                          onChange={(val) =>
                            setSocietyNocStatus(val as RealEstateManagedAsset['societyNocStatus'])
                          }
                          options={[
                            { value: 'Not Applicable', label: 'Not Applicable' },
                            { value: 'Pending Developer NOC', label: 'Pending Developer NOC' },
                            { value: 'Society Formed', label: 'Society Formed' },
                            { value: 'Share Certificate Issued', label: 'Share Certificate Issued' },
                          ]}
                        />
                      </div>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleSaveCustodyAndStatus()}
                        className={`${CP_PRIMARY_BTN} w-full`}
                      >
                        Save Custody &amp; Status
                      </button>
                    </div>
                  )}

                  {assetTab === 'rent' && (
                    <div className="space-y-3">
                      <form onSubmit={handleLogRent} className="space-y-2.5">
                        <div className="grid grid-cols-2 gap-2">
                          <div className={CP_FIELD_CELL}>
                            <label className={CP_LABEL}>Month (YYYY-MM)</label>
                            <input
                              type="text"
                              value={monthKey}
                              onChange={(e) => setMonthKey(e.target.value)}
                              className={CP_INPUT}
                            />
                          </div>
                          <div className={CP_FIELD_CELL}>
                            <label className={CP_LABEL}>Rent Due</label>
                            <input
                              type="number"
                              value={rentDue}
                              onChange={(e) => setRentDue(e.target.value)}
                              className={CP_INPUT}
                            />
                          </div>
                          <div className={CP_FIELD_CELL}>
                            <label className={CP_LABEL}>Society Maint.</label>
                            <input
                              type="number"
                              value={maintenanceDue}
                              onChange={(e) => setMaintenanceDue(e.target.value)}
                              className={CP_INPUT}
                            />
                          </div>
                          <div className={CP_FIELD_CELL}>
                            <label className={CP_LABEL}>Collected</label>
                            <input
                              type="number"
                              value={collectedAmount}
                              onChange={(e) => setCollectedAmount(e.target.value)}
                              className={CP_INPUT}
                            />
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button type="submit" disabled={busy} className={`${CP_PRIMARY_BTN} flex-1`}>
                            Log Rent Collection
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePrintOwnerStatement(activeAsset)}
                            className={CP_SECONDARY_BTN}
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Print</span>
                          </button>
                        </div>
                      </form>

                      <div className="space-y-2">
                        {(activeAsset.rentLedger || []).map((r) => (
                          <div
                            key={r.monthKey}
                            className="p-3 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-2 tabular-nums"
                          >
                            <div>
                              <div className="font-semibold text-slate-900 dark:text-zinc-100">
                                {r.monthKey}
                              </div>
                              <div className="text-[11px] text-slate-600 dark:text-zinc-400">
                                Collected {formatMoney(r.collectedAmount, 'INR')} · Fee -{formatMoney(r.managementFeeDeducted, 'INR')}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                                Net {formatMoney(r.netOwnerPayout, 'INR')}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                                {r.status}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {assetTab === 'tickets' && (
                    <div className="space-y-3">
                      <form onSubmit={handleAddTicket} className="space-y-2.5">
                        <div className={CP_FIELD_CELL}>
                          <label className={CP_LABEL}>Issue Summary</label>
                          <input
                            type="text"
                            value={ticketTitle}
                            onChange={(e) => setTicketTitle(e.target.value)}
                            placeholder="e.g. AC compressor servicing"
                            className={CP_INPUT}
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className={CP_FIELD_CELL}>
                            <label className={CP_LABEL}>Category</label>
                            <ReSelect
                              value={ticketCategory}
                              onChange={(val) =>
                                setTicketCategory(
                                  val as
                                    | 'Plumbing'
                                    | 'Electrical'
                                    | 'AC & Appliances'
                                    | 'Painting & Civil'
                                    | 'Society & Common Area'
                                )
                              }
                              options={[
                                { value: 'Plumbing', label: 'Plumbing' },
                                { value: 'Electrical', label: 'Electrical' },
                                { value: 'AC & Appliances', label: 'AC & Appliances' },
                                { value: 'Painting & Civil', label: 'Painting & Civil' },
                                { value: 'Society & Common Area', label: 'Society & Common Area' },
                              ]}
                            />
                          </div>
                          <div className={CP_FIELD_CELL}>
                            <label className={CP_LABEL}>Est. Cost</label>
                            <input
                              type="number"
                              value={ticketCost}
                              onChange={(e) => setTicketCost(e.target.value)}
                              placeholder="2500"
                              className={CP_INPUT}
                            />
                          </div>
                        </div>
                        <button type="submit" disabled={busy} className={`${CP_PRIMARY_BTN} w-full`}>
                          Log Repair Ticket
                        </button>
                      </form>

                      <div className="space-y-2">
                        {(activeAsset.maintenanceTickets || []).map((t) => (
                          <div
                            key={t.ticketId}
                            className="p-3 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 space-y-2"
                          >
                            <div>
                              <div className="font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                                {t.ticketId} · {t.title}
                              </div>
                              <div className="text-[11px] text-slate-600 dark:text-zinc-400 tabular-nums">
                                {t.category} · Est. {formatMoney(t.estimatedCost, 'INR')} · {t.status}
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {!t.ownerApproved && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleUpdateTicket(t.ticketId, {
                                      ownerApproved: true,
                                      status: 'In Progress',
                                    })
                                  }
                                  className={CP_SECONDARY_BTN}
                                >
                                  Owner Approve
                                </button>
                              )}
                              {t.status !== 'Completed' && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleUpdateTicket(t.ticketId, { status: 'Completed' })
                                  }
                                  className={CP_SECONDARY_BTN}
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                  <span>Done</span>
                                </button>
                              )}
                              <BrokerIconButton
                                label="Send WhatsApp approval request"
                                onClick={() => {
                                  const msg = `Dear ${activeAsset.ownerName}, maintenance ticket ${t.ticketId} (${t.title}) on ${activeAsset.propertyTitle} has an estimated cost of ${formatMoney(t.estimatedCost, 'INR')}. Reply YES to approve.`;
                                  window.open(
                                    `https://wa.me/${activeAsset.ownerPhone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(msg)}`,
                                    '_blank'
                                  );
                                }}
                              >
                                <Send className="w-3.5 h-3.5" />
                              </BrokerIconButton>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {assetTab === 'resale' && (
                    <div className="space-y-3">
                      <div className={CP_FIELD_CELL}>
                        <label className={CP_LABEL}>Target Exit Price (INR)</label>
                        <input
                          type="number"
                          value={targetExitPrice}
                          onChange={(e) => setTargetExitPrice(e.target.value)}
                          placeholder="45000000"
                          className={CP_INPUT}
                        />
                      </div>
                      <label className="flex items-center gap-2 font-medium text-slate-700 dark:text-zinc-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={resaleMandateSigned}
                          onChange={(e) => setResaleMandateSigned(e.target.checked)}
                          className="rounded border-slate-300"
                        />
                        <span>Secondary Resale Exclusivity Signed</span>
                      </label>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleSaveCustodyAndStatus()}
                        className={`${CP_PRIMARY_BTN} w-full`}
                      >
                        Save Exit Target
                      </button>
                    </div>
                  )}
                </BrokerCrossfade>
              </div>
            </div>
          )}
        </BrokerSplitInspector>
      </div>

      <ReConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove Managed Asset"
        description={
          deleteTarget
            ? `Remove ${deleteTarget.asset.propertyTitle} (${deleteTarget.asset.assetCode}) from managed portfolio?`
            : ''
        }
        confirmLabel="Remove Asset"
        destructive
        loading={deleting}
        anchorEl={deleteTarget?.anchorEl || null}
        onConfirm={() => void handleDeleteAsset()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
