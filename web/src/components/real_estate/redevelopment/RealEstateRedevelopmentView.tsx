'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiClient } from '@/lib/api';
import { RealEstateSocietyRedev } from '@/types/realEstate';
import {
  Building,
  Calculator,
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  Landmark,
  MapPin,
  Plus,
  Trash2,
  UserPlus,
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
  ReConfirmDialog,
  ReEmptyState,
  ReModal,
  ReToastBanner,
  useReToast
} from '../shared/RealEstatePrimitives';
import {
  escapeHtml,
  exportSafeCsv,
  extractErrorMessage,
  formatCompactMoney,
  formatMoney,
  openPrintableHtml
} from '../shared/realEstateUtils';

export function RealEstateRedevelopmentView() {
  const { toast, showToast, clearToast } = useReToast();
  const [societies, setSocieties] = useState<RealEstateSocietyRedev[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [loading, setLoading] = useState(true);

  // Interactive Calculator inputs (clamped safely)
  const [calcExistingCarpet, setCalcExistingCarpet] = useState<number>(750);
  const [calcBonusPct, setCalcBonusPct] = useState<number>(35);
  const [calcRentRate, setCalcRentRate] = useState<number>(115);

  // Society Modal
  const [societyModalOpen, setSocietyModalOpen] = useState(false);
  const [editingSociety, setEditingSociety] = useState<RealEstateSocietyRedev | null>(null);
  const [savingSociety, setSavingSociety] = useState(false);
  const [socForm, setSocForm] = useState({
    societyName: '',
    societyRegistrationNumber: '',
    location: '',
    city: 'Mumbai',
    totalMembers: 42,
    consentedMembers: 28,
    plotAreaSqMtrs: 2400,
    existingBuiltUpSqFt: 38000,
    baseFSI: 1.33,
    sanctionableFSI: 4.05,
    totalSaleableComponentSqFt: 64000,
    minimumCarpetEntitlementPct: 35,
    hardshipAllowancePerSqFtMonth: 115,
    corpusFundPerMember: 1800000,
    status: 'Feasibility' as RealEstateSocietyRedev['status']
  });

  // Add Member Modal
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [savingMember, setSavingMember] = useState(false);
  const [memberForm, setMemberForm] = useState({
    flatNumber: '',
    memberName: '',
    existingCarpetSqFt: 720,
    hasConsented: true
  });

  const [deleteTarget, setDeleteTarget] = useState<{
    item: RealEstateSocietyRedev;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchSocieties = useCallback(async (showSpinner = true) => {
    try {
      if (showSpinner) setLoading(true);
      const res = await apiClient<{ success: boolean; societies: RealEstateSocietyRedev[] }>(
        '/api/real-estate/societies'
      );
      if (res?.societies) {
        setSocieties(res.societies);
        setSelectedId((prev) => {
          const target =
            (prev && res.societies.find((s) => s._id === prev)) || res.societies[0] || null;
          if (target) {
            setCalcBonusPct(target.minimumCarpetEntitlementPct || 35);
            setCalcRentRate(target.hardshipAllowancePerSqFtMonth || 110);
          }
          return target?._id || '';
        });
      }
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load societies ledger.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void Promise.resolve().then(() => fetchSocieties(false));
  }, [fetchSocieties]);

  const activeSociety = useMemo(
    () => societies.find((s) => s._id === selectedId) || societies[0] || null,
    [societies, selectedId]
  );

  const handleSelectSociety = (soc: RealEstateSocietyRedev) => {
    setSelectedId(soc._id);
    setCalcBonusPct(soc.minimumCarpetEntitlementPct || 35);
    setCalcRentRate(soc.hardshipAllowancePerSqFtMonth || 110);
  };

  const entitlementCalc = useMemo(() => {
    const safeArea = Math.max(100, Math.min(20000, Number(calcExistingCarpet) || 650));
    const safeBonus = Math.max(0, Math.min(100, Number(calcBonusPct) || 0));
    const safeRate = Math.max(10, Math.min(2000, Number(calcRentRate) || 100));
    const newReraCarpet = Math.round(safeArea * (1 + safeBonus / 100));
    const monthlyTransitRent = Math.round(safeArea * safeRate);
    const transitRent36Months = monthlyTransitRent * 36;
    return { safeArea, safeBonus, safeRate, newReraCarpet, monthlyTransitRent, transitRent36Months };
  }, [calcExistingCarpet, calcBonusPct, calcRentRate]);

  const openCreateSociety = () => {
    setEditingSociety(null);
    setSocForm({
      societyName: '',
      societyRegistrationNumber: `BOM/HSG/${Math.floor(1000 + Math.random() * 8999)}/1988`,
      location: 'Bandra West',
      city: 'Mumbai',
      totalMembers: 40,
      consentedMembers: 22,
      plotAreaSqMtrs: 2200,
      existingBuiltUpSqFt: 35000,
      baseFSI: 1.33,
      sanctionableFSI: 4.05,
      totalSaleableComponentSqFt: 58000,
      minimumCarpetEntitlementPct: 35,
      hardshipAllowancePerSqFtMonth: 120,
      corpusFundPerMember: 1800000,
      status: 'Feasibility'
    });
    setSocietyModalOpen(true);
  };

  const openEditSociety = (s: RealEstateSocietyRedev) => {
    setEditingSociety(s);
    setSocForm({
      societyName: s.societyName,
      societyRegistrationNumber: s.societyRegistrationNumber,
      location: s.location,
      city: s.city,
      totalMembers: s.totalMembers,
      consentedMembers: s.consentedMembers,
      plotAreaSqMtrs: s.plotAreaSqMtrs,
      existingBuiltUpSqFt: s.existingBuiltUpSqFt,
      baseFSI: s.baseFSI,
      sanctionableFSI: s.sanctionableFSI,
      totalSaleableComponentSqFt: s.totalSaleableComponentSqFt,
      minimumCarpetEntitlementPct: s.minimumCarpetEntitlementPct,
      hardshipAllowancePerSqFtMonth: s.hardshipAllowancePerSqFtMonth,
      corpusFundPerMember: s.corpusFundPerMember,
      status: s.status
    });
    setSocietyModalOpen(true);
  };

  const handleSaveSociety = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!socForm.societyName.trim() || !socForm.location.trim()) {
      showToast('Society name and locality are required.', 'error');
      return;
    }
    try {
      setSavingSociety(true);
      if (editingSociety) {
        const res = await apiClient<{ success: boolean; society: RealEstateSocietyRedev }>(
          `/api/real-estate/societies/${editingSociety._id}`,
          { method: 'PUT', body: JSON.stringify(socForm) }
        );
        if (res?.society) {
          setSocieties((prev) => prev.map((s) => (s._id === editingSociety._id ? res.society : s)));
        }
        showToast(`Updated society "${socForm.societyName}".`);
      } else {
        const res = await apiClient<{ success: boolean; society: RealEstateSocietyRedev }>(
          '/api/real-estate/societies',
          { method: 'POST', body: JSON.stringify(socForm) }
        );
        if (res?.society) {
          setSocieties((prev) => [res.society, ...prev]);
          setSelectedId(res.society._id);
        }
        showToast(`Added society "${socForm.societyName}".`);
      }
      setSocietyModalOpen(false);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to save society record.'), 'error');
    } finally {
      setSavingSociety(false);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSociety || !memberForm.flatNumber.trim() || !memberForm.memberName.trim()) {
      showToast('Flat number and member name are required.', 'error');
      return;
    }
    try {
      setSavingMember(true);
      const res = await apiClient<{ success: boolean; society: RealEstateSocietyRedev }>(
        `/api/real-estate/societies/${activeSociety._id}/members`,
        { method: 'POST', body: JSON.stringify(memberForm) }
      );
      if (res?.society) {
        setSocieties((prev) => prev.map((s) => (s._id === activeSociety._id ? res.society : s)));
      }
      setMemberModalOpen(false);
      setMemberForm({ flatNumber: '', memberName: '', existingCarpetSqFt: 720, hasConsented: true });
      showToast('Registered society member & recalculated Section 79A quorum.');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to add member.'), 'error');
    } finally {
      setSavingMember(false);
    }
  };

  const handleToggleConsent = async (memberIdx: number) => {
    if (!activeSociety) return;
    try {
      const res = await apiClient<{ success: boolean; society: RealEstateSocietyRedev }>(
        `/api/real-estate/societies/${activeSociety._id}/members/${memberIdx}/toggle-consent`,
        { method: 'PATCH' }
      );
      if (res?.society) {
        setSocieties((prev) => prev.map((s) => (s._id === activeSociety._id ? res.society : s)));
      }
      showToast('Updated member Section 79A consent & quorum percentage.');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to update consent status.'), 'error');
    }
  };

  const handleDeleteSociety = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget.item;
    try {
      setDeleting(true);
      await apiClient(`/api/real-estate/societies/${target._id}`, { method: 'DELETE' });
      const remaining = societies.filter((s) => s._id !== target._id);
      setSocieties(remaining);
      setSelectedId(remaining[0]?._id || '');
      setDeleteTarget(null);
      showToast(`Deleted "${target.societyName}".`);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to remove society.'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleExportMembers = () => {
    if (!activeSociety) return;
    exportSafeCsv(
      `${activeSociety.societyName.toLowerCase().replace(/\s+/g, '-')}-consent-roll`,
      ['Flat No', 'Member Name', 'Existing Carpet (SqFt)', 'Entitled New Carpet (SqFt)', 'Consent 79A', 'Transit Rent Paid Till'],
      (activeSociety.members || []).map((m) => [
        m.flatNumber,
        m.memberName,
        m.existingCarpetSqFt,
        m.entitledCarpetSqFt,
        m.hasConsented ? 'Consented' : 'Pending',
        m.transitRentPaidTill || 'Pending Vacation'
      ])
    );
    showToast('Exported Section 79A society member ledger.');
  };

  const handlePrintFeasibility = () => {
    if (!activeSociety) return;
    const ok = openPrintableHtml(
      `${activeSociety.societyName} · Redevelopment Feasibility`,
      `<div class="doc-header">
        <div>
          <div class="doc-brand">${escapeHtml(activeSociety.societyName)}</div>
          <div class="doc-sub">Reg: ${escapeHtml(activeSociety.societyRegistrationNumber)} · ${escapeHtml(activeSociety.location)}, ${escapeHtml(activeSociety.city)}</div>
        </div>
        <div class="doc-meta">
          <div><span class="badge">${escapeHtml(activeSociety.status)}</span></div>
          <div>Quorum: <strong>${escapeHtml(activeSociety.consentPercentage)}%</strong> (${escapeHtml(activeSociety.consentedMembers)}/${escapeHtml(activeSociety.totalMembers)})</div>
        </div>
      </div>
      <div class="grid-2">
        <div><strong>Plot Area:</strong> ${escapeHtml(activeSociety.plotAreaSqMtrs)} Sq.Mtrs</div>
        <div><strong>FSI Unlock:</strong> ${escapeHtml(activeSociety.baseFSI)} → ${escapeHtml(activeSociety.sanctionableFSI)} (DCPR 2034)</div>
        <div><strong>Free Sale Component:</strong> ${escapeHtml(activeSociety.totalSaleableComponentSqFt.toLocaleString())} Sq.Ft</div>
        <div><strong>Bonus Carpet Offer:</strong> +${escapeHtml(activeSociety.minimumCarpetEntitlementPct)}% Extra</div>
        <div><strong>Monthly Hardship Rent:</strong> ${escapeHtml(formatMoney(activeSociety.hardshipAllowancePerSqFtMonth, 'INR'))} / Sq.Ft</div>
        <div><strong>Corpus Fund / Member:</strong> ${escapeHtml(formatMoney(activeSociety.corpusFundPerMember, 'INR'))}</div>
      </div>
      <div class="section-title">Member Entitlement Ledger</div>
      <table>
        <thead><tr><th>Flat</th><th>Member Name</th><th class="text-right">Existing Sq.Ft</th><th class="text-right">Entitled Sq.Ft</th><th>Consent</th></tr></thead>
        <tbody>
          ${(activeSociety.members || [])
            .map(
              (m) => `<tr><td>${escapeHtml(m.flatNumber)}</td><td>${escapeHtml(m.memberName)}</td><td class="text-right">${escapeHtml(m.existingCarpetSqFt)}</td><td class="text-right">${escapeHtml(m.entitledCarpetSqFt)}</td><td>${m.hasConsented ? 'Signed' : 'Pending'}</td></tr>`
            )
            .join('')}
        </tbody>
      </table>`
    );
    if (!ok) showToast('Popup blocked — enable popups to print feasibility sheet.', 'info');
  };

  return (
    <div className="p-4 sm:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
            <Landmark className="w-6 h-6 text-emerald-500 shrink-0" />
            Society Redevelopment, Land &amp; FSI Engine
          </h1>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
            DCPR 2034 FSI Yield · Section 79A Quorum Tracker (51%+) · Transit Hardship Rent &amp; Corpus Modeling
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeSociety && (
            <>
              <button type="button" onClick={handleExportMembers} className={RE_BTN_SECONDARY}>
                <Download className="w-3.5 h-3.5" /> CSV
              </button>
              <button type="button" onClick={handlePrintFeasibility} className={RE_BTN_SECONDARY}>
                <FileSpreadsheet className="w-3.5 h-3.5" /> Print Brief
              </button>
            </>
          )}
          <button type="button" onClick={openCreateSociety} className={RE_BTN_PRIMARY}>
            <Plus className="w-3.5 h-3.5" /> Add Society Proposal
          </button>
        </div>
      </div>

      {/* Multi-Society Switcher */}
      {societies.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className={RE_PILL_BAR}>
            {societies.map((s) => (
              <button
                key={s._id}
                type="button"
                onClick={() => handleSelectSociety(s)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  activeSociety?._id === s._id ? RE_PILL_ACTIVE : RE_PILL_IDLE
                }`}
              >
                {s.societyName} ({s.consentPercentage}%)
              </button>
            ))}
          </div>

          {activeSociety && (
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => openEditSociety(activeSociety)} className={RE_BTN_SECONDARY}>
                <Edit3 className="w-3.5 h-3.5" /> Edit Society
              </button>
              <button
                type="button"
                onClick={(e) => setDeleteTarget({ item: activeSociety, anchorEl: e.currentTarget })}
                className="p-2 rounded-xl border border-rose-200/80 dark:border-rose-500/25 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                aria-label="Delete society"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {loading ? (
        <div className={`${RE_CARD} h-64 animate-pulse`} />
      ) : !activeSociety ? (
        <ReEmptyState
          icon={<Building className="w-5 h-5" />}
          title="No redevelopment proposals active"
          description="Create a housing society proposal to model DCPR FSI unlock, carpet entitlement, and track 79A consent."
          action={
            <button type="button" onClick={openCreateSociety} className={RE_BTN_PRIMARY}>
              <Plus className="w-3.5 h-3.5" /> Create Proposal
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          {/* Left 2 Columns: FSI Summary & Member Consent Roll */}
          <div className="xl:col-span-2 space-y-5">
            {/* Society Overview Card */}
            <div className={`${RE_CARD} p-5 space-y-4`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-[10px] font-bold">
                      {activeSociety.status}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-zinc-400">
                      {activeSociety.societyRegistrationNumber}
                    </span>
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white mt-1.5">
                    {activeSociety.societyName}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 flex items-center gap-1 mt-0.5">
                    <MapPin className="w-3.5 h-3.5" /> {activeSociety.location}, {activeSociety.city}
                  </p>
                </div>

                <div className="text-left sm:text-right">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                    Section 79A Quorum
                  </p>
                  <p
                    className={`text-2xl font-extrabold ${
                      activeSociety.consentPercentage >= 51
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {activeSociety.consentPercentage}%
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    {activeSociety.consentedMembers} of {activeSociety.totalMembers} consented
                  </p>
                </div>
              </div>

              {/* 51% threshold progress bar */}
              <div className="relative pt-1">
                <div className="h-2.5 rounded-full bg-slate-100 dark:bg-white/[0.07] overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      activeSociety.consentPercentage >= 51 ? 'bg-emerald-500' : 'bg-amber-500'
                    }`}
                    style={{ width: `${Math.min(100, activeSociety.consentPercentage)}%` }}
                  />
                </div>
                <p className="text-[10px] text-slate-500 dark:text-zinc-400 mt-1 flex justify-between">
                  <span>0% Initial</span>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    51% Statutory Legal Threshold {activeSociety.consentPercentage >= 51 ? '· Cleared ✓' : ''}
                  </span>
                  <span>100%</span>
                </p>
              </div>

              {/* Key Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#111216] border border-slate-200/60 dark:border-white/[0.06]">
                  <p className="text-[10px] text-slate-500 dark:text-zinc-400">Plot Area</p>
                  <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                    {activeSociety.plotAreaSqMtrs.toLocaleString()} Sq.M
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#111216] border border-slate-200/60 dark:border-white/[0.06]">
                  <p className="text-[10px] text-slate-500 dark:text-zinc-400">Sanctioned FSI</p>
                  <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {activeSociety.baseFSI} → {activeSociety.sanctionableFSI}x
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#111216] border border-slate-200/60 dark:border-white/[0.06]">
                  <p className="text-[10px] text-slate-500 dark:text-zinc-400">Free-Sale Potential</p>
                  <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                    {activeSociety.totalSaleableComponentSqFt.toLocaleString()} SqFt
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#111216] border border-slate-200/60 dark:border-white/[0.06]">
                  <p className="text-[10px] text-slate-500 dark:text-zinc-400">Member Corpus</p>
                  <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                    {formatCompactMoney(activeSociety.corpusFundPerMember, 'INR')}
                  </p>
                </div>
              </div>
            </div>

            {/* Member Consent Table */}
            <div className={`${RE_CARD} overflow-hidden`}>
              <div className="px-5 py-4 border-b border-slate-200/80 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-emerald-500" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Society Members &amp; Consent Ledger ({(activeSociety.members || []).length})
                  </h3>
                </div>
                <button type="button" onClick={() => setMemberModalOpen(true)} className={RE_BTN_SECONDARY}>
                  <UserPlus className="w-3.5 h-3.5 text-emerald-500" /> Add Member
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200/70 dark:border-white/[0.06] text-[10px] uppercase tracking-wider text-slate-500 dark:text-zinc-400 bg-slate-50/70 dark:bg-[#121216]">
                      <th className="py-3 px-4 font-bold">Flat</th>
                      <th className="py-3 px-4 font-bold">Member Name</th>
                      <th className="py-3 px-4 font-bold text-right">Old Carpet</th>
                      <th className="py-3 px-4 font-bold text-right">Entitled (+{activeSociety.minimumCarpetEntitlementPct}%)</th>
                      <th className="py-3 px-4 font-bold text-center">Consent Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                    {(activeSociety.members || []).length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500 dark:text-zinc-400">
                          No individual flats added yet. Click &quot;Add Member&quot; to begin quorum tracking.
                        </td>
                      </tr>
                    ) : (
                      activeSociety.members.map((m, idx) => (
                        <tr key={`${m.flatNumber}-${idx}`} className="hover:bg-slate-50/60 dark:hover:bg-white/[0.02]">
                          <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">{m.flatNumber}</td>
                          <td className="py-3 px-4 text-slate-700 dark:text-zinc-200">{m.memberName}</td>
                          <td className="py-3 px-4 text-right font-mono text-slate-600 dark:text-zinc-300">
                            {m.existingCarpetSqFt} sq.ft
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                            {m.entitledCarpetSqFt} sq.ft
                          </td>
                          <td className="py-3 px-4 text-center">
                            <button
                              type="button"
                              onClick={() => handleToggleConsent(idx)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold border transition-colors cursor-pointer ${
                                m.hasConsented
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/25'
                                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30 hover:bg-amber-500/25'
                              }`}
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              {m.hasConsented ? 'Consented' : 'Pending'}
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Right Column: Interactive Carpet Entitlement & Hardship Rent Calculator */}
          <div className="space-y-5">
            <div className={`${RE_CARD} p-5 space-y-4`}>
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <Calculator className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Member Entitlement Simulator
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Clamped DCPR bonus area &amp; 36-month transit modeling
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label className={RE_LABEL}>Existing Member Carpet Area (Sq.Ft)</label>
                  <input
                    type="number"
                    min={100}
                    max={20000}
                    value={calcExistingCarpet}
                    onChange={(e) => setCalcExistingCarpet(Number(e.target.value))}
                    className={RE_INPUT}
                  />
                </div>
                <div>
                  <label className={RE_LABEL}>Proposed Additional Free Carpet (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={calcBonusPct}
                    onChange={(e) => setCalcBonusPct(Number(e.target.value))}
                    className={RE_INPUT}
                  />
                </div>
                <div>
                  <label className={RE_LABEL}>Hardship / Transit Rent Rate (₹ / Sq.Ft / Mo)</label>
                  <input
                    type="number"
                    min={10}
                    max={2000}
                    value={calcRentRate}
                    onChange={(e) => setCalcRentRate(Number(e.target.value))}
                    className={RE_INPUT}
                  />
                </div>
              </div>

              <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600 dark:text-zinc-300">New Entitled RERA Carpet</span>
                  <span className="font-extrabold text-emerald-700 dark:text-emerald-400 text-sm">
                    {entitlementCalc.newReraCarpet.toLocaleString()} Sq.Ft
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600 dark:text-zinc-300">Monthly Transit Payout</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {formatMoney(entitlementCalc.monthlyTransitRent, 'INR')} / mo
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600 dark:text-zinc-300">36-Month Project Rent Reserve</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {formatCompactMoney(entitlementCalc.transitRent36Months, 'INR')}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs pt-2 border-t border-emerald-500/20">
                  <span className="text-slate-600 dark:text-zinc-300">Society Corpus Payout</span>
                  <span className="font-bold text-emerald-700 dark:text-emerald-400">
                    {formatCompactMoney(activeSociety.corpusFundPerMember, 'INR')}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Society Modal */}
      <ReModal
        open={societyModalOpen}
        onClose={() => setSocietyModalOpen(false)}
        title={editingSociety ? `Edit ${editingSociety.societyName}` : 'Add Housing Society Redevelopment Proposal'}
        footer={
          <>
            <button type="button" onClick={() => setSocietyModalOpen(false)} className={RE_BTN_SECONDARY}>
              Cancel
            </button>
            <button type="submit" form="society-form" disabled={savingSociety} className={RE_BTN_PRIMARY}>
              {savingSociety ? 'Saving...' : editingSociety ? 'Update Society' : 'Create Proposal'}
            </button>
          </>
        }
      >
        <form id="society-form" onSubmit={handleSaveSociety} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={RE_LABEL}>Society Name</label>
              <input
                type="text"
                placeholder="e.g. Pali Hill Sagar CHS Ltd"
                value={socForm.societyName}
                onChange={(e) => setSocForm({ ...socForm, societyName: e.target.value })}
                className={RE_INPUT}
                required
              />
            </div>
            <div>
              <label className={RE_LABEL}>Registration Number</label>
              <input
                type="text"
                value={socForm.societyRegistrationNumber}
                onChange={(e) => setSocForm({ ...socForm, societyRegistrationNumber: e.target.value })}
                className={RE_INPUT}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={RE_LABEL}>Micro-Market / Locality</label>
              <input
                type="text"
                value={socForm.location}
                onChange={(e) => setSocForm({ ...socForm, location: e.target.value })}
                className={RE_INPUT}
                required
              />
            </div>
            <div>
              <label className={RE_LABEL}>City</label>
              <input
                type="text"
                value={socForm.city}
                onChange={(e) => setSocForm({ ...socForm, city: e.target.value })}
                className={RE_INPUT}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Stage</label>
              <select
                value={socForm.status}
                onChange={(e) => setSocForm({ ...socForm, status: e.target.value as RealEstateSocietyRedev['status'] })}
                className={RE_INPUT}
              >
                <option value="Feasibility">Feasibility</option>
                <option value="Tender Issued">Tender Issued</option>
                <option value="DA Executed">DA Executed</option>
                <option value="Vacation & Demolition">Vacation &amp; Demolition</option>
                <option value="Construction">Construction</option>
                <option value="Handover">Handover</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className={RE_LABEL}>Total Members</label>
              <input
                type="number"
                min={1}
                value={socForm.totalMembers}
                onChange={(e) => setSocForm({ ...socForm, totalMembers: Number(e.target.value) })}
                className={RE_INPUT}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Consented</label>
              <input
                type="number"
                min={0}
                value={socForm.consentedMembers}
                onChange={(e) => setSocForm({ ...socForm, consentedMembers: Number(e.target.value) })}
                className={RE_INPUT}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Sanction FSI</label>
              <input
                type="number"
                step={0.05}
                value={socForm.sanctionableFSI}
                onChange={(e) => setSocForm({ ...socForm, sanctionableFSI: Number(e.target.value) })}
                className={RE_INPUT}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Bonus Carpet %</label>
              <input
                type="number"
                value={socForm.minimumCarpetEntitlementPct}
                onChange={(e) => setSocForm({ ...socForm, minimumCarpetEntitlementPct: Number(e.target.value) })}
                className={RE_INPUT}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={RE_LABEL}>Plot Area (Sq.M)</label>
              <input
                type="number"
                value={socForm.plotAreaSqMtrs}
                onChange={(e) => setSocForm({ ...socForm, plotAreaSqMtrs: Number(e.target.value) })}
                className={RE_INPUT}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Saleable Sq.Ft</label>
              <input
                type="number"
                value={socForm.totalSaleableComponentSqFt}
                onChange={(e) => setSocForm({ ...socForm, totalSaleableComponentSqFt: Number(e.target.value) })}
                className={RE_INPUT}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Corpus / Member (₹)</label>
              <input
                type="number"
                value={socForm.corpusFundPerMember}
                onChange={(e) => setSocForm({ ...socForm, corpusFundPerMember: Number(e.target.value) })}
                className={RE_INPUT}
              />
            </div>
          </div>
        </form>
      </ReModal>

      {/* Add Member Modal */}
      <ReModal
        open={memberModalOpen}
        onClose={() => setMemberModalOpen(false)}
        title="Register Society Flat & Member"
        subtitle={activeSociety?.societyName}
        footer={
          <>
            <button type="button" onClick={() => setMemberModalOpen(false)} className={RE_BTN_SECONDARY}>
              Cancel
            </button>
            <button type="submit" form="add-member-form" disabled={savingMember} className={RE_BTN_PRIMARY}>
              {savingMember ? 'Adding...' : 'Add Flat Member'}
            </button>
          </>
        }
      >
        <form id="add-member-form" onSubmit={handleAddMember} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={RE_LABEL}>Flat / Unit Number</label>
              <input
                type="text"
                placeholder="e.g. B-402"
                value={memberForm.flatNumber}
                onChange={(e) => setMemberForm({ ...memberForm, flatNumber: e.target.value })}
                className={RE_INPUT}
                required
              />
            </div>
            <div>
              <label className={RE_LABEL}>Existing Carpet (Sq.Ft)</label>
              <input
                type="number"
                min={100}
                max={20000}
                value={memberForm.existingCarpetSqFt}
                onChange={(e) => setMemberForm({ ...memberForm, existingCarpetSqFt: Number(e.target.value) })}
                className={RE_INPUT}
                required
              />
            </div>
          </div>

          <div>
            <label className={RE_LABEL}>Member Full Name</label>
            <input
              type="text"
              placeholder="e.g. Mr. Rajeshwar Deshmukh"
              value={memberForm.memberName}
              onChange={(e) => setMemberForm({ ...memberForm, memberName: e.target.value })}
              className={RE_INPUT}
              required
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={memberForm.hasConsented}
              onChange={(e) => setMemberForm({ ...memberForm, hasConsented: e.target.checked })}
              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            Member has submitted signed Section 79A Consent Affidavit
          </label>
        </form>
      </ReModal>

      <ReConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Society Proposal"
        description={`Remove "${deleteTarget?.item.societyName}" and its member roll? This action cannot be undone.`}
        confirmLabel="Delete Society"
        destructive
        loading={deleting}
        anchorEl={deleteTarget?.anchorEl ?? null}
        onConfirm={handleDeleteSociety}
        onCancel={() => setDeleteTarget(null)}
      />

      <ReToastBanner toast={toast} onClose={clearToast} />
    </div>
  );
}
