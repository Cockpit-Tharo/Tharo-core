'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiClient } from '@/lib/api';
import {
  DeveloperRegistration,
  RealEstateChannelPartner,
  RealEstateProject
} from '@/types/realEstate';
import {
  Award,
  CheckCircle2,
  Download,
  Edit3,
  ExternalLink,
  Megaphone,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Users
} from 'lucide-react';
import {
  RE_BTN_PRIMARY,
  RE_BTN_SECONDARY,
  RE_CARD,
  RE_INPUT,
  RE_LABEL,
  RE_PILL_ACTIVE,
  RE_PILL_BAR,
  RE_PILL_IDLE,
  RE_SURFACE,
  ReConfirmDialog,
  ReEmptyState,
  ReModal,
  ReToastBanner,
  useReToast
} from '../shared/RealEstatePrimitives';
import {
  buildWhatsAppUrl,
  exportSafeCsv,
  extractErrorMessage,
  formatCompactMoney
} from '../shared/realEstateUtils';

export function DeveloperChannelPartnersView() {
  const { toast, showToast, clearToast } = useReToast();
  const [partners, setPartners] = useState<RealEstateChannelPartner[]>([]);
  const [projects, setProjects] = useState<RealEstateProject[]>([]);
  const [cpRegistrations, setCpRegistrations] = useState<DeveloperRegistration[]>([]);
  const [activeTab, setActiveTab] = useState<'directory' | 'registrations'>('directory');
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [tierFilter, setTierFilter] = useState('all');
  const [countryFilter, setCountryFilter] = useState<'all' | 'IN' | 'AE'>('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Create / Edit CP Modal
  const [cpModalOpen, setCpModalOpen] = useState(false);
  const [editingCp, setEditingCp] = useState<RealEstateChannelPartner | null>(null);
  const [savingCp, setSavingCp] = useState(false);
  const [cpForm, setCpForm] = useState({
    agencyName: '',
    contactPerson: '',
    phone: '',
    email: '',
    reraNumber: '',
    country: 'IN' as 'IN' | 'AE',
    tier: 'Gold CP' as RealEstateChannelPartner['tier'],
    commissionSlabPct: 2.5,
    verificationStatus: 'Verified' as RealEstateChannelPartner['verificationStatus'],
    taggingProtectionDays: 45,
    notes: ''
  });

  // Broadcast Collateral Modal
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [broadcasting, setBroadcasting] = useState(false);
  const [broadcastForm, setBroadcastForm] = useState({
    tier: 'all',
    projectName: 'Skyline Elysium Towers',
    message: 'Updated Floor Plans, Launch Cost Sheet & +0.5% Accelerator Slab now live for verified partners!'
  });
  const [launchLinks, setLaunchLinks] = useState<
    { id: string; agencyName: string; phone: string; whatsappUrl: string }[]
  >([]);

  const [deleteTarget, setDeleteTarget] = useState<{
    item: RealEstateChannelPartner;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchData = useCallback(async (showSpinner = true) => {
    try {
      if (showSpinner) setLoading(true);
      const [cpRes, prjRes, regRes] = await Promise.all([
        apiClient<{ success: boolean; partners: RealEstateChannelPartner[] }>('/api/real-estate/channel-partners'),
        apiClient<{ success: boolean; projects: RealEstateProject[] }>('/api/real-estate/projects').catch(() => ({
          success: true,
          projects: [] as RealEstateProject[]
        })),
        apiClient<{ success: boolean; registrations?: DeveloperRegistration[] }>(
          '/api/real-estate/cp-registrations'
        ).catch(() => ({
          success: true,
          registrations: [] as DeveloperRegistration[]
        }))
      ]);
      if (cpRes?.partners) setPartners(cpRes.partners);
      if (prjRes?.projects) setProjects(prjRes.projects);
      if (Array.isArray(regRes?.registrations)) setCpRegistrations(regRes.registrations);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load channel partners.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void Promise.resolve().then(() => fetchData(false));
  }, [fetchData]);

  const filteredPartners = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return partners.filter((p) => {
      if (tierFilter !== 'all' && p.tier !== tierFilter) return false;
      if (countryFilter !== 'all' && p.country !== countryFilter) return false;
      if (statusFilter !== 'all' && p.verificationStatus !== statusFilter) return false;
      if (q) {
        const hay = `${p.agencyName} ${p.contactPerson} ${p.reraNumber} ${p.phone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [partners, tierFilter, countryFilter, statusFilter, searchQuery]);

  const kpis = useMemo(() => {
    const verified = partners.filter((p) => p.verificationStatus === 'Verified').length;
    const totalBookings = partners.reduce((acc, p) => acc + (p.bookingsCount || 0), 0);
    const totalGmvInr = partners
      .filter((p) => p.country === 'IN')
      .reduce((acc, p) => acc + (p.bookedValue || 0), 0);
    const totalGmvAed = partners
      .filter((p) => p.country === 'AE')
      .reduce((acc, p) => acc + (p.bookedValue || 0), 0);
    const kitsSent = partners.reduce((acc, p) => acc + (p.collateralBroadcastsCount || 0), 0);
    return { verified, totalBookings, totalGmvInr, totalGmvAed, kitsSent };
  }, [partners]);

  const openCreateCp = () => {
    setEditingCp(null);
    setCpForm({
      agencyName: '',
      contactPerson: '',
      phone: '',
      email: '',
      reraNumber: '',
      country: 'IN',
      tier: 'Gold CP',
      commissionSlabPct: 2.5,
      verificationStatus: 'Verified',
      taggingProtectionDays: 45,
      notes: ''
    });
    setCpModalOpen(true);
  };

  const openEditCp = (cp: RealEstateChannelPartner) => {
    setEditingCp(cp);
    setCpForm({
      agencyName: cp.agencyName,
      contactPerson: cp.contactPerson,
      phone: cp.phone,
      email: cp.email || '',
      reraNumber: cp.reraNumber,
      country: cp.country,
      tier: cp.tier,
      commissionSlabPct: cp.commissionSlabPct,
      verificationStatus: cp.verificationStatus,
      taggingProtectionDays: cp.taggingProtectionDays,
      notes: cp.notes || ''
    });
    setCpModalOpen(true);
  };

  const handleSaveCp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cpForm.agencyName.trim() || !cpForm.contactPerson.trim() || !cpForm.reraNumber.trim()) {
      showToast('Agency name, contact person, and RERA/DLD license are required.', 'error');
      return;
    }
    try {
      setSavingCp(true);
      const payload = {
        ...cpForm,
        currency: cpForm.country === 'AE' ? 'AED' : 'INR'
      };
      if (editingCp) {
        const res = await apiClient<{ success: boolean; partner: RealEstateChannelPartner }>(
          `/api/real-estate/channel-partners/${editingCp._id}`,
          { method: 'PUT', body: JSON.stringify(payload) }
        );
        if (res?.partner) setPartners((prev) => prev.map((p) => (p._id === editingCp._id ? res.partner : p)));
        showToast(`Updated CP agency "${cpForm.agencyName}".`);
      } else {
        const res = await apiClient<{ success: boolean; partner: RealEstateChannelPartner }>(
          '/api/real-estate/channel-partners',
          { method: 'POST', body: JSON.stringify(payload) }
        );
        if (res?.partner) setPartners((prev) => [res.partner, ...prev]);
        showToast(`Registered CP agency "${cpForm.agencyName}".`);
      }
      setCpModalOpen(false);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to save channel partner.'), 'error');
    } finally {
      setSavingCp(false);
    }
  };

  const handleToggleVerify = async (cp: RealEstateChannelPartner) => {
    const nextStatus = cp.verificationStatus === 'Verified' ? 'Pending Review' : 'Verified';
    try {
      const res = await apiClient<{ success: boolean; partner: RealEstateChannelPartner }>(
        `/api/real-estate/channel-partners/${cp._id}`,
        { method: 'PUT', body: JSON.stringify({ verificationStatus: nextStatus }) }
      );
      if (res?.partner) setPartners((prev) => prev.map((p) => (p._id === cp._id ? res.partner : p)));
      showToast(`${cp.agencyName} marked as ${nextStatus}.`);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to update CP verification.'), 'error');
    }
  };

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setBroadcasting(true);
      const res = await apiClient<{
        success: boolean;
        dispatchedCount: number;
        launchLinks: { id: string; agencyName: string; phone: string; whatsappUrl: string }[];
      }>('/api/real-estate/channel-partners/broadcast', {
        method: 'POST',
        body: JSON.stringify(broadcastForm)
      });
      if (res?.launchLinks) setLaunchLinks(res.launchLinks);
      showToast(`Dispatched launch kit to ${res.dispatchedCount} verified Channel Partners!`);
      await fetchData();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Collateral broadcast failed.'), 'error');
    } finally {
      setBroadcasting(false);
    }
  };

  const handleDeleteCp = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget.item;
    try {
      setDeleting(true);
      await apiClient(`/api/real-estate/channel-partners/${target._id}`, { method: 'DELETE' });
      setPartners((prev) => prev.filter((p) => p._id !== target._id));
      showToast(`Removed ${target.agencyName} from CP directory.`);
      setDeleteTarget(null);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to delete channel partner.'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleExport = () => {
    exportSafeCsv(
      'channel-partner-network',
      ['Agency Name', 'Contact Person', 'Phone', 'RERA / DLD Reg', 'Country', 'Tier', 'Slab %', 'Bookings', 'Booked Value', 'Protection Days', 'Status'],
      filteredPartners.map((p) => [
        p.agencyName,
        p.contactPerson,
        p.phone,
        p.reraNumber,
        p.country,
        p.tier,
        p.commissionSlabPct,
        p.bookingsCount,
        p.bookedValue,
        p.taggingProtectionDays,
        p.verificationStatus
      ])
    );
    showToast('Exported safe CP directory CSV.');
  };

  return (
    <div className="p-4 sm:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
            <Users className="w-6 h-6 text-emerald-500 shrink-0" />
            Channel Partner (CP) Empanelment &amp; Payout Network
          </h1>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
            MahaRERA / RERA Broker Registry · Lead Tagging Conflict Window · Collateral Broadcast Engine
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-white/[0.1] p-1 bg-slate-100/80 dark:bg-white/[0.04]">
            <button
              type="button"
              onClick={() => setActiveTab('directory')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                activeTab === 'directory'
                  ? 'bg-white dark:bg-[#222229] text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-500 dark:text-zinc-400'
              }`}
            >
              Partner Directory ({partners.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('registrations')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                activeTab === 'registrations'
                  ? 'bg-white dark:bg-[#222229] text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-500 dark:text-zinc-400'
              }`}
            >
              Lead Registrations ({cpRegistrations.length})
            </button>
          </div>
          <button type="button" onClick={handleExport} className={RE_BTN_SECONDARY}>
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setLaunchLinks([]);
              if (projects[0]) setBroadcastForm((prev) => ({ ...prev, projectName: projects[0].name }));
              setBroadcastOpen(true);
            }}
            className={RE_BTN_SECONDARY}
          >
            <Megaphone className="w-3.5 h-3.5 text-emerald-500" />
            Broadcast Collateral Kit
          </button>
          <button type="button" onClick={openCreateCp} className={RE_BTN_PRIMARY}>
            <Plus className="w-3.5 h-3.5" />
            Register CP Agency
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className={`${RE_CARD} p-4`}>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            Verified Broker Agencies
          </p>
          <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1.5">
            {kpis.verified} / {partners.length}
          </p>
          <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1 font-medium">
            RERA / ORN KYC validated
          </p>
        </div>

        <div className={`${RE_CARD} p-4`}>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            CP Sourced Bookings
          </p>
          <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1.5">{kpis.totalBookings} Units</p>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">Deduplicated via walk-in lock</p>
        </div>

        <div className={`${RE_CARD} p-4`}>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            Partner Booked GMV
          </p>
          <p className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1.5">
            {kpis.totalGmvInr > 0 ? formatCompactMoney(kpis.totalGmvInr, 'INR') : formatCompactMoney(kpis.totalGmvAed, 'AED')}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
            {kpis.totalGmvAed > 0 && kpis.totalGmvInr > 0 ? `+ ${formatCompactMoney(kpis.totalGmvAed, 'AED')} UAE` : 'Combined channel volume'}
          </p>
        </div>

        <div className={`${RE_CARD} p-4`}>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            Launch Kits Broadcasted
          </p>
          <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1.5">{kpis.kitsSent}</p>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">Brochures, floorplans &amp; price sheets</p>
        </div>
      </div>

      {/* Filters or Registrations Queue */}
      {activeTab === 'registrations' ? (
        <div className={`${RE_CARD} overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/90 dark:bg-white/[0.03] border-b border-slate-200/80 dark:border-white/[0.08] text-slate-600 dark:text-zinc-400">
                <tr>
                  <th className="px-4 py-3 font-semibold">Buyer &amp; Reg Code</th>
                  <th className="px-3 py-3 font-semibold">Developer &amp; Project</th>
                  <th className="px-3 py-3 font-semibold">Channel Partner</th>
                  <th className="px-3 py-3 font-semibold">Validity</th>
                  <th className="px-3 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {cpRegistrations.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                      No CP buyer registrations submitted yet
                    </td>
                  </tr>
                ) : (
                  cpRegistrations.map((reg) => (
                    <tr key={`${reg.leadId}-${reg.registrationCode}`}>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900 dark:text-zinc-100">
                          {reg.leadName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                          {reg.leadPhone} · {reg.registrationCode}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-medium text-slate-800 dark:text-zinc-200">
                          {reg.developerName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                          {reg.projectName}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-slate-700 dark:text-zinc-300">
                        {reg.channelPartnerName || reg.registeredBy || 'Partner'}
                      </td>
                      <td className="px-3 py-3 tabular-nums text-slate-600 dark:text-zinc-300">
                        {typeof reg.daysLeft === 'number'
                          ? reg.daysLeft < 0
                            ? `Expired ${Math.abs(reg.daysLeft)}d ago`
                            : `${reg.daysLeft}d left`
                          : `${reg.validityDays}d`}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`font-semibold ${
                            reg.status === 'Rejected - Duplicate' || reg.status === 'Expired'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {reg.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              if (!reg.leadId) return;
                              await apiClient(
                                `/api/real-estate/leads/${reg.leadId}/registrations/${reg.registrationCode}`,
                                {
                                  method: 'PATCH',
                                  body: JSON.stringify({ status: 'Accepted' })
                                }
                              );
                              showToast(`Accepted ${reg.registrationCode}.`);
                              void fetchData(false);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (!reg.leadId) return;
                              await apiClient(
                                `/api/real-estate/leads/${reg.leadId}/registrations/${reg.registrationCode}`,
                                {
                                  method: 'PATCH',
                                  body: JSON.stringify({
                                    status: 'Rejected - Duplicate',
                                    conflictReason: 'Marked duplicate by Developer desk'
                                  })
                                }
                              );
                              showToast(`Marked ${reg.registrationCode} duplicate.`, 'info');
                              void fetchData(false);
                            }}
                            className={RE_BTN_SECONDARY}
                          >
                            Duplicate
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <>
      {/* Filters */}
      <div className={`${RE_SURFACE} p-3.5 flex flex-col xl:flex-row items-stretch xl:items-center gap-3`}>
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search agency name, principal, RERA / DLD ORN number, phone..."
            className={`${RE_INPUT} pl-9`}
          />
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
          <div className={`${RE_PILL_BAR} shrink-0`}>
            {(['all', 'Platinum CP', 'Gold CP', 'Silver CP', 'International CP'] as const).map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => setTierFilter(tier)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  tierFilter === tier ? RE_PILL_ACTIVE : RE_PILL_IDLE
                }`}
              >
                {tier === 'all' ? 'All Tiers' : tier.replace(' CP', '')}
              </button>
            ))}
          </div>

          <select
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value as 'all' | 'IN' | 'AE')}
            className={`${RE_INPUT} sm:w-40 shrink-0`}
          >
            <option value="all">All Markets</option>
            <option value="IN">India (MahaRERA)</option>
            <option value="AE">Dubai (RERA ORN)</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className={`${RE_INPUT} sm:w-36 shrink-0`}
          >
            <option value="all">All Statuses</option>
            <option value="Verified">Verified</option>
            <option value="Pending Review">Pending Review</option>
            <option value="Suspended">Suspended</option>
          </select>
        </div>
      </div>

      {/* CP Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className={`${RE_CARD} h-48 animate-pulse`} />
          ))}
        </div>
      ) : filteredPartners.length === 0 ? (
        <ReEmptyState
          icon={<Award className="w-5 h-5" />}
          title="No channel partners match filters"
          description="Onboard RERA-registered broker agencies with custom commission slabs and walk-in lead protection windows."
          action={
            <button type="button" onClick={openCreateCp} className={RE_BTN_PRIMARY}>
              <Plus className="w-3.5 h-3.5" /> Register CP Agency
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredPartners.map((cp) => {
            const waUrl = buildWhatsAppUrl(
              cp.phone,
              `Hi ${cp.contactPerson} (${cp.agencyName}), checking in regarding our active project availability & ${cp.commissionSlabPct}% slab incentives.`
            );
            return (
              <div key={cp._id} className={`${RE_CARD} p-4 sm:p-5 flex flex-col justify-between gap-4`}>
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-[10px] font-bold">
                          {cp.tier} · {cp.commissionSlabPct}%
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/[0.06] text-[10px] font-bold text-slate-600 dark:text-zinc-300">
                          {cp.country === 'AE' ? 'Dubai ORN' : 'MahaRERA'}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-2 truncate">
                        {cp.agencyName}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                        Principal: <strong className="text-slate-700 dark:text-zinc-200">{cp.contactPerson}</strong>
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleVerify(cp)}
                      title="Click to toggle verification status"
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 cursor-pointer transition-colors ${
                        cp.verificationStatus === 'Verified'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                          : cp.verificationStatus === 'Suspended'
                          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30'
                          : 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30'
                      }`}
                    >
                      {cp.verificationStatus}
                    </button>
                  </div>

                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#111216] border border-slate-200/70 dark:border-white/[0.06] grid grid-cols-3 gap-2 text-center">
                    <div>
                      <p className="text-[10px] text-slate-500 dark:text-zinc-400">Bookings</p>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">{cp.bookingsCount}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500 dark:text-zinc-400">Booked GMV</p>
                      <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                        {formatCompactMoney(cp.bookedValue, cp.currency)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500 dark:text-zinc-400">Lead Lock</p>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">{cp.taggingProtectionDays}d</p>
                    </div>
                  </div>

                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 space-y-1">
                    <p className="flex items-center gap-1.5 font-mono text-[10px] text-slate-600 dark:text-zinc-300">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      {cp.reraNumber}
                    </p>
                    <p className="flex items-center gap-1.5">
                      <Phone className="w-3 h-3 shrink-0" />
                      {cp.phone}
                    </p>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-slate-100 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
                  {waUrl ? (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
                    >
                      WhatsApp CP <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : (
                    <span className="text-[11px] text-slate-400">No phone</span>
                  )}

                  <div className="flex items-center gap-1.5">
                    <button type="button" onClick={() => openEditCp(cp)} className={RE_BTN_SECONDARY}>
                      <Edit3 className="w-3 h-3" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={(e) => setDeleteTarget({ item: cp, anchorEl: e.currentTarget })}
                      aria-label={`Delete ${cp.agencyName}`}
                      className="p-2 rounded-xl border border-rose-200/80 dark:border-rose-500/25 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
        </>
      )}

      {/* Register / Edit CP Modal */}
      <ReModal
        open={cpModalOpen}
        onClose={() => setCpModalOpen(false)}
        title={editingCp ? `Edit ${editingCp.agencyName}` : 'Empanel Channel Partner Agency'}
        subtitle="RERA / DLD verified broker onboarding with commission slab & tagging window"
        footer={
          <>
            <button type="button" onClick={() => setCpModalOpen(false)} className={RE_BTN_SECONDARY}>
              Cancel
            </button>
            <button type="submit" form="cp-form" disabled={savingCp} className={RE_BTN_PRIMARY}>
              {savingCp ? 'Saving...' : editingCp ? 'Save Partner' : 'Empanel Partner'}
            </button>
          </>
        }
      >
        <form id="cp-form" onSubmit={handleSaveCp} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={RE_LABEL}>Agency Name</label>
              <input
                type="text"
                value={cpForm.agencyName}
                onChange={(e) => setCpForm({ ...cpForm, agencyName: e.target.value })}
                className={RE_INPUT}
                required
              />
            </div>
            <div>
              <label className={RE_LABEL}>Principal / Key Contact</label>
              <input
                type="text"
                value={cpForm.contactPerson}
                onChange={(e) => setCpForm({ ...cpForm, contactPerson: e.target.value })}
                className={RE_INPUT}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={RE_LABEL}>Phone (with Country Code)</label>
              <input
                type="text"
                placeholder="+91 98200 11223"
                value={cpForm.phone}
                onChange={(e) => setCpForm({ ...cpForm, phone: e.target.value })}
                className={RE_INPUT}
                required
              />
            </div>
            <div>
              <label className={RE_LABEL}>Email</label>
              <input
                type="email"
                value={cpForm.email}
                onChange={(e) => setCpForm({ ...cpForm, email: e.target.value })}
                className={RE_INPUT}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={RE_LABEL}>RERA / DLD License Number</label>
              <input
                type="text"
                placeholder="A51900018842 / ORN-28411"
                value={cpForm.reraNumber}
                onChange={(e) => setCpForm({ ...cpForm, reraNumber: e.target.value })}
                className={RE_INPUT}
                required
              />
            </div>
            <div>
              <label className={RE_LABEL}>Jurisdiction</label>
              <select
                value={cpForm.country}
                onChange={(e) => setCpForm({ ...cpForm, country: e.target.value as 'IN' | 'AE' })}
                className={RE_INPUT}
              >
                <option value="IN">India (INR · MahaRERA)</option>
                <option value="AE">Dubai / UAE (AED · DLD)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="col-span-2">
              <label className={RE_LABEL}>Partner Tier</label>
              <select
                value={cpForm.tier}
                onChange={(e) => setCpForm({ ...cpForm, tier: e.target.value as RealEstateChannelPartner['tier'] })}
                className={RE_INPUT}
              >
                <option value="Platinum CP">Platinum CP</option>
                <option value="Gold CP">Gold CP</option>
                <option value="Silver CP">Silver CP</option>
                <option value="International CP">International CP</option>
              </select>
            </div>
            <div>
              <label className={RE_LABEL}>Slab %</label>
              <input
                type="number"
                step={0.1}
                min={0}
                max={25}
                value={cpForm.commissionSlabPct}
                onChange={(e) => setCpForm({ ...cpForm, commissionSlabPct: Number(e.target.value) })}
                className={RE_INPUT}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Lock Days</label>
              <input
                type="number"
                min={0}
                max={365}
                value={cpForm.taggingProtectionDays}
                onChange={(e) => setCpForm({ ...cpForm, taggingProtectionDays: Number(e.target.value) })}
                className={RE_INPUT}
              />
            </div>
          </div>

          <div>
            <label className={RE_LABEL}>Verification Status</label>
            <select
              value={cpForm.verificationStatus}
              onChange={(e) =>
                setCpForm({
                  ...cpForm,
                  verificationStatus: e.target.value as RealEstateChannelPartner['verificationStatus']
                })
              }
              className={RE_INPUT}
            >
              <option value="Verified">Verified</option>
              <option value="Pending Review">Pending Review</option>
              <option value="Suspended">Suspended</option>
            </select>
          </div>
        </form>
      </ReModal>

      {/* Broadcast Collateral Kit Modal */}
      <ReModal
        open={broadcastOpen}
        onClose={() => setBroadcastOpen(false)}
        title="Broadcast Project Collateral Kit"
        subtitle="Dispatch updated brochures, floor plans & brokerage slab alerts to verified Channel Partners"
        footer={
          <>
            <button type="button" onClick={() => setBroadcastOpen(false)} className={RE_BTN_SECONDARY}>
              Close
            </button>
            <button type="submit" form="cp-broadcast-form" disabled={broadcasting} className={RE_BTN_PRIMARY}>
              {broadcasting ? 'Dispatching...' : 'Dispatch Kit & Generate WhatsApp Links'}
            </button>
          </>
        }
      >
        <form id="cp-broadcast-form" onSubmit={handleBroadcast} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={RE_LABEL}>Target CP Tier</label>
              <select
                value={broadcastForm.tier}
                onChange={(e) => setBroadcastForm({ ...broadcastForm, tier: e.target.value })}
                className={RE_INPUT}
              >
                <option value="all">All Verified CPs</option>
                <option value="Platinum CP">Platinum CPs Only</option>
                <option value="Gold CP">Gold CPs Only</option>
                <option value="Silver CP">Silver CPs Only</option>
                <option value="International CP">International CPs</option>
              </select>
            </div>
            <div>
              <label className={RE_LABEL}>Project</label>
              <input
                type="text"
                value={broadcastForm.projectName}
                onChange={(e) => setBroadcastForm({ ...broadcastForm, projectName: e.target.value })}
                className={RE_INPUT}
                required
              />
            </div>
          </div>

          <div>
            <label className={RE_LABEL}>Partner Kit Message</label>
            <textarea
              rows={3}
              value={broadcastForm.message}
              onChange={(e) => setBroadcastForm({ ...broadcastForm, message: e.target.value })}
              className={RE_INPUT}
              required
            />
          </div>

          {launchLinks.length > 0 && (
            <div className="pt-2 border-t border-slate-200/80 dark:border-white/[0.08] space-y-2">
              <p className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" /> Direct WhatsApp Kit Links Ready
              </p>
              <div className="max-h-44 overflow-y-auto space-y-1.5">
                {launchLinks.map((link) => (
                  <a
                    key={link.id}
                    href={link.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#16161b] border border-slate-200/70 dark:border-white/[0.06] text-xs font-semibold hover:border-emerald-500/40"
                  >
                    <span>{link.agencyName}</span>
                    <span className="text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                      Send <ExternalLink className="w-3 h-3" />
                    </span>
                  </a>
                ))}
              </div>
            </div>
          )}
        </form>
      </ReModal>

      <ReConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove Channel Partner"
        description={`Remove "${deleteTarget?.item.agencyName}" (${deleteTarget?.item.reraNumber}) from your partner registry?`}
        confirmLabel="Remove Agency"
        destructive
        loading={deleting}
        anchorEl={deleteTarget?.anchorEl ?? null}
        onConfirm={handleDeleteCp}
        onCancel={() => setDeleteTarget(null)}
      />

      <ReToastBanner toast={toast} onClose={clearToast} />
    </div>
  );
}
