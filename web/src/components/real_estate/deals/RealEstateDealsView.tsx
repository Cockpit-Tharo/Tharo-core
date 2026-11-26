'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiClient } from '@/lib/api';
import {
  DeveloperStaffMember,
  RealEstateDeal,
  RealEstateLead,
  RealEstatePaymentDemand
} from '@/types/realEstate';
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Download,
  Edit3,
  FileCheck2,
  LayoutGrid,
  List,
  Plus,
  Printer,
  Search,
  Trash2,
  UserCheck,
  Wallet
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
  escapeHtml,
  exportSafeCsv,
  extractErrorMessage,
  formatCompactMoney,
  formatMoney,
  openPrintableHtml
} from '../shared/realEstateUtils';

const STAGES: RealEstateDeal['stage'][] = [
  'Qualified',
  'Proposal',
  'Negotiation',
  'Token Received',
  'Agreement Executed',
  'Closed Won'
];

export const RealEstateDealsView: React.FC = () => {
  const { toast, showToast, clearToast } = useReToast();
  const [deals, setDeals] = useState<RealEstateDeal[]>([]);
  const [staffList, setStaffList] = useState<DeveloperStaffMember[]>([]);
  const [clientOptions, setClientOptions] = useState<RealEstateLead[]>([]);
  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [loading, setLoading] = useState(true);

  const [viewMode, setViewMode] = useState<'kanban' | 'ledger'>('kanban');
  const [searchQuery, setSearchQuery] = useState('');
  const [stageFilter, setStageFilter] = useState('all');

  // Create / Edit Deal Modal
  const [dealModalOpen, setDealModalOpen] = useState(false);
  const [editingDeal, setEditingDeal] = useState<RealEstateDeal | null>(null);
  const [savingDeal, setSavingDeal] = useState(false);
  const [dealForm, setDealForm] = useState({
    dealNumber: '',
    clientName: '',
    clientPhone: '',
    clientEmail: '',
    agentName: '',
    channelPartnerName: '',
    projectName: 'Skyline Elysium Towers',
    unitNumber: '',
    propertyOrUnitTitle: '',
    dealType: 'Off-Plan Booking' as RealEstateDeal['dealType'],
    dealValue: 42000000,
    totalPaid: 1000000,
    commissionPercentage: 2.0,
    country: 'IN' as 'IN' | 'AE' | 'GLOBAL',
    stage: 'Negotiation' as RealEstateDeal['stage'],
    bbaStatus: 'Draft' as NonNullable<RealEstateDeal['bbaStatus']>,
    tokenAmount: 500000,
    tokenExpiresAt: '',
    expectedCloseDate: '',
    notes: ''
  });

  // Deal Room Details / Offer / Linked Demands Modal
  const [activeDeal, setActiveDeal] = useState<RealEstateDeal | null>(null);
  const [complianceAlert, setComplianceAlert] = useState<{
    warnings: string[];
    retryLabel: string;
    onRetry: () => Promise<void>;
  } | null>(null);
  const [dealDemands, setDealDemands] = useState<RealEstatePaymentDemand[]>([]);
  const [loadingDemands, setLoadingDemands] = useState(false);
  const [offerAmount, setOfferAmount] = useState('');
  const [offerTerms, setOfferTerms] = useState('');
  const [offeredBy, setOfferedBy] = useState<'Buyer' | 'Developer'>('Buyer');
  const [submittingAction, setSubmittingAction] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<{
    item: RealEstateDeal;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchDeals = useCallback(async (showSpinner = true) => {
    try {
      if (showSpinner) setLoading(true);
      const [res, staffRes, leadsRes] = await Promise.all([
        apiClient<{ success: boolean; deals: RealEstateDeal[] }>('/api/real-estate/deals'),
        apiClient<{ success: boolean; staff: DeveloperStaffMember[] }>('/api/real-estate/leads/staff').catch(() => ({
          success: true,
          staff: [] as DeveloperStaffMember[]
        })),
        apiClient<{ success: boolean; leads: RealEstateLead[] }>(
          '/api/real-estate/leads?vertical=developer_os&recordType=database&limit=100'
        ).catch(() => ({
          success: true,
          leads: [] as RealEstateLead[]
        }))
      ]);
      if (res?.deals) setDeals(res.deals);
      if (staffRes?.staff) setStaffList(staffRes.staff);
      if (leadsRes?.leads) setClientOptions(leadsRes.leads);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load deals pipeline.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void Promise.resolve().then(() => fetchDeals(false));
  }, [fetchDeals]);

  const filteredDeals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return deals.filter((d) => {
      if (stageFilter !== 'all' && d.stage !== stageFilter) return false;
      if (q) {
        const hay = `${d.dealNumber} ${d.clientName} ${d.propertyOrUnitTitle} ${d.agentName} ${d.allotmentNumber || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [deals, stageFilter, searchQuery]);

  const openCreateModal = () => {
    setEditingDeal(null);
    setSelectedLeadId('');
    setDealForm({
      dealNumber: `DL-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 8999)}`,
      clientName: '',
      clientPhone: '',
      clientEmail: '',
      agentName: staffList[0]?.name || '',
      channelPartnerName: '',
      projectName: 'Skyline Elysium Towers',
      unitNumber: '',
      propertyOrUnitTitle: '',
      dealType: 'Off-Plan Booking',
      dealValue: 42000000,
      totalPaid: 500000,
      commissionPercentage: 2.0,
      country: 'IN',
      stage: 'Token Received',
      bbaStatus: 'Draft',
      tokenAmount: 500000,
      tokenExpiresAt: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
      expectedCloseDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
      notes: ''
    });
    setDealModalOpen(true);
  };

  const openEditModal = (d: RealEstateDeal) => {
    setEditingDeal(d);
    setSelectedLeadId('');
    setDealForm({
      dealNumber: d.dealNumber,
      clientName: d.clientName,
      clientPhone: d.clientPhone,
      clientEmail: d.clientEmail || '',
      agentName: d.agentName,
      channelPartnerName: d.channelPartnerName || '',
      projectName: d.projectName || 'Skyline Elysium Towers',
      unitNumber: d.unitNumber || '',
      propertyOrUnitTitle: d.propertyOrUnitTitle,
      dealType: d.dealType,
      dealValue: d.dealValue,
      totalPaid: d.totalPaid || 0,
      commissionPercentage: d.commissionPercentage,
      country: d.country,
      stage: d.stage,
      bbaStatus: d.bbaStatus || 'Draft',
      tokenAmount: d.tokenAmount ?? 500000,
      tokenExpiresAt: d.tokenExpiresAt ? new Date(d.tokenExpiresAt).toISOString().slice(0, 10) : '',
      expectedCloseDate: d.expectedCloseDate ? new Date(d.expectedCloseDate).toISOString().slice(0, 10) : '',
      notes: d.notes || ''
    });
    setComplianceAlert(null);
    setDealModalOpen(true);
  };

  const submitDealPayload = async (confirmOverride = false) => {
    const currency = dealForm.country === 'AE' ? 'AED' : 'INR';
    const payload = {
      ...dealForm,
      leadId: selectedLeadId || undefined,
      currency,
      tokenExpiresAt: dealForm.tokenExpiresAt || undefined,
      grossCommission: Math.round(dealForm.dealValue * (dealForm.commissionPercentage / 100)),
      expectedCloseDate: dealForm.expectedCloseDate || new Date(Date.now() + 30 * 86400000).toISOString(),
      ...(confirmOverride ? { confirmOverride: true } : {})
    };
    if (editingDeal) {
      const res = await apiClient<{ success: boolean; deal: RealEstateDeal; complianceWarnings?: string[] }>(
        `/api/real-estate/deals/${editingDeal._id}`,
        { method: 'PUT', body: JSON.stringify(payload) }
      );
      if (res?.deal) {
        setDeals((prev) => prev.map((d) => (d._id === editingDeal._id ? res.deal : d)));
        if (activeDeal?._id === editingDeal._id) setActiveDeal(res.deal);
      }
      if (res?.complianceWarnings?.length) {
        showToast(`Saved with RERA warning: ${res.complianceWarnings[0]}`, 'info');
      } else {
        showToast(`Updated booking "${dealForm.dealNumber}".`);
      }
    } else {
      const res = await apiClient<{ success: boolean; deal: RealEstateDeal; complianceWarnings?: string[] }>(
        '/api/real-estate/deals',
        { method: 'POST', body: JSON.stringify(payload) }
      );
      if (res?.deal) setDeals((prev) => [res.deal, ...prev]);
      if (res?.complianceWarnings?.length) {
        showToast(`Created with RERA warning: ${res.complianceWarnings[0]}`, 'info');
      } else {
        showToast(`Created booking deal "${dealForm.dealNumber}".`);
      }
    }
    setComplianceAlert(null);
    setDealModalOpen(false);
  };

  const handleSaveDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dealForm.clientName.trim() || !dealForm.propertyOrUnitTitle.trim()) {
      showToast('Client name and property/unit title are required.', 'error');
      return;
    }
    try {
      setSavingDeal(true);
      await submitDealPayload(false);
    } catch (err) {
      const apiErr = err as { status?: number; code?: string; data?: { complianceWarnings?: string[] } };
      if (apiErr.status === 422 || apiErr.code === 'COMPLIANCE_BLOCKED') {
        const warnings = apiErr.data?.complianceWarnings?.length
          ? apiErr.data.complianceWarnings
          : [extractErrorMessage(err, 'Compliance guard blocked this transition.')];
        setComplianceAlert({
          warnings,
          retryLabel: 'Override & Save Deal',
          onRetry: async () => {
            try {
              setSavingDeal(true);
              await submitDealPayload(true);
            } finally {
              setSavingDeal(false);
            }
          }
        });
      } else {
        showToast(extractErrorMessage(err, 'Failed to save booking deal.'), 'error');
      }
    } finally {
      setSavingDeal(false);
    }
  };

  const openDealInspection = async (d: RealEstateDeal) => {
    setActiveDeal(d);
    setComplianceAlert(null);
    setOfferAmount(String(d.dealValue));
    setOfferTerms('');
    try {
      setLoadingDemands(true);
      const res = await apiClient<{ success: boolean; demands: RealEstatePaymentDemand[] }>(
        `/api/real-estate/demands?dealNumber=${encodeURIComponent(d.dealNumber)}`
      );
      setDealDemands(res?.demands || []);
    } catch {
      setDealDemands([]);
    } finally {
      setLoadingDemands(false);
    }
  };

  const handleAdvanceStage = async (d: RealEstateDeal, confirmOverride = false) => {
    const idx = STAGES.indexOf(d.stage);
    const nextStage = idx >= 0 && idx < STAGES.length - 1 ? STAGES[idx + 1] : 'Closed Won';
    try {
      const res = await apiClient<{ success: boolean; deal: RealEstateDeal; complianceWarnings?: string[] }>(
        `/api/real-estate/deals/${d._id}`,
        {
          method: 'PUT',
          body: JSON.stringify({ stage: nextStage, ...(confirmOverride ? { confirmOverride: true } : {}) })
        }
      );
      if (res?.deal) {
        setDeals((prev) => prev.map((item) => (item._id === d._id ? res.deal : item)));
        if (activeDeal?._id === d._id) setActiveDeal(res.deal);
      }
      setComplianceAlert(null);
      if (res?.complianceWarnings?.length) {
        showToast(`${d.dealNumber} advanced with warning: ${res.complianceWarnings[0]}`, 'info');
      } else {
        showToast(`${d.dealNumber} advanced to "${nextStage}".`);
      }
    } catch (err) {
      const apiErr = err as { status?: number; code?: string; data?: { complianceWarnings?: string[] } };
      if (apiErr.status === 422 || apiErr.code === 'COMPLIANCE_BLOCKED') {
        const warnings = apiErr.data?.complianceWarnings?.length
          ? apiErr.data.complianceWarnings
          : [extractErrorMessage(err, 'Compliance guard blocked stage transition.')];
        setActiveDeal(d);
        setComplianceAlert({
          warnings,
          retryLabel: `Override & Advance to ${nextStage}`,
          onRetry: async () => handleAdvanceStage(d, true)
        });
      } else {
        showToast(extractErrorMessage(err, 'Unable to update deal stage.'), 'error');
      }
    }
  };

  const handleGenerateAllotment = async (d: RealEstateDeal, markExecuted: boolean, confirmOverride = false) => {
    try {
      setSubmittingAction(true);
      const res = await apiClient<{ success: boolean; deal: RealEstateDeal }>(
        `/api/real-estate/deals/${d._id}/generate-allotment`,
        {
          method: 'POST',
          body: JSON.stringify({ markExecuted, ...(confirmOverride ? { confirmOverride: true } : {}) })
        }
      );
      if (res?.deal) {
        setDeals((prev) => prev.map((item) => (item._id === d._id ? res.deal : item)));
        setActiveDeal(res.deal);
        setComplianceAlert(null);
        showToast(
          markExecuted
            ? `Executed BBA & Allotment ${res.deal.allotmentNumber}!`
            : `Issued Allotment ${res.deal.allotmentNumber} for buyer e-sign.`
        );
      }
    } catch (err) {
      const apiErr = err as { status?: number; code?: string; data?: { complianceWarnings?: string[] } };
      if (apiErr.status === 422 || apiErr.code === 'COMPLIANCE_BLOCKED') {
        const warnings = apiErr.data?.complianceWarnings?.length
          ? apiErr.data.complianceWarnings
          : [extractErrorMessage(err, 'Compliance guard blocked BBA execution.')];
        setComplianceAlert({
          warnings,
          retryLabel: markExecuted ? 'Override & Execute BBA' : 'Override & Issue Allotment',
          onRetry: async () => handleGenerateAllotment(d, markExecuted, true)
        });
      } else {
        showToast(extractErrorMessage(err, 'Failed to generate allotment.'), 'error');
      }
    } finally {
      setSubmittingAction(false);
    }
  };

  const handlePrintAllotment = (d: RealEstateDeal) => {
    const ok = openPrintableHtml(
      `Allotment Letter · ${d.allotmentNumber || d.dealNumber}`,
      `<div class="doc-header">
        <div>
          <div class="doc-brand">PROVISIONAL RERA ALLOTMENT &amp; BOOKING ADVICE</div>
          <div class="doc-sub">Allotment #: ${escapeHtml(d.allotmentNumber || d.dealNumber)} · ${escapeHtml(d.projectName || d.propertyOrUnitTitle)}</div>
        </div>
        <div class="doc-meta">
          <div>BBA Status: <span class="badge">${escapeHtml(d.bbaStatus || d.stage)}</span></div>
          <div>Date: ${escapeHtml(new Date().toLocaleDateString())}</div>
        </div>
      </div>
      <div class="grid-2">
        <div><strong>Primary Allottee:</strong> ${escapeHtml(d.clientName)}</div>
        <div><strong>Contact Phone:</strong> ${escapeHtml(d.clientPhone)}</div>
        <div><strong>Allotted Unit:</strong> ${escapeHtml(d.propertyOrUnitTitle)}</div>
        <div><strong>Sales RM / CP:</strong> ${escapeHtml(d.agentName)}${d.channelPartnerName ? ` (${escapeHtml(d.channelPartnerName)})` : ''}</div>
      </div>
      <table>
        <thead><tr><th>Consideration &amp; Collection Summary</th><th class="text-right">Value (${escapeHtml(d.currency)})</th></tr></thead>
        <tbody>
          <tr><td>Total Agreement Value</td><td class="text-right">${escapeHtml(formatMoney(d.dealValue, d.currency))}</td></tr>
          <tr><td>Booking Token / Receipts Posted</td><td class="text-right">${escapeHtml(formatMoney(d.totalPaid || 0, d.currency))}</td></tr>
          <tr class="total-row"><td>Balance Construction-Linked Receivable</td><td class="text-right">${escapeHtml(formatMoney(Math.max(0, d.dealValue - (d.totalPaid || 0)), d.currency))}</td></tr>
        </tbody>
      </table>
      <div className="footer-note">Issued under Indian State RERA Escrow Governance. All stage payments route 70% into the Designated RERA Project Construction Account.</div>`
    );
    if (!ok) showToast('Popup blocked — enable popups to print Allotment Letter.', 'info');
  };

  const handleAddOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDeal || !offerAmount) return;
    try {
      setSubmittingAction(true);
      const res = await apiClient<{ success: boolean; deal: RealEstateDeal }>(
        `/api/real-estate/deals/${activeDeal._id}/offer`,
        {
          method: 'POST',
          body: JSON.stringify({ offeredBy, amount: Number(offerAmount), terms: offerTerms })
        }
      );
      if (res?.deal) {
        setDeals((prev) => prev.map((d) => (d._id === activeDeal._id ? res.deal : d)));
        setActiveDeal(res.deal);
        setOfferTerms('');
        showToast('Logged formal offer into Deal Room history.');
      }
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to submit offer.'), 'error');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleDeleteDeal = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget.item;
    try {
      setDeleting(true);
      await apiClient(`/api/real-estate/deals/${target._id}`, { method: 'DELETE' });
      setDeals((prev) => prev.filter((d) => d._id !== target._id));
      if (activeDeal?._id === target._id) setActiveDeal(null);
      setDeleteTarget(null);
      showToast(`Deleted booking deal "${target.dealNumber}".`);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to delete deal.'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleExportCsv = () => {
    exportSafeCsv(
      'developer-booking-deals',
      ['Deal #', 'Allotment #', 'Client', 'Phone', 'Property / Unit', 'Stage', 'BBA Status', 'Value', 'Paid', 'Currency', 'Agent', 'CP Agency'],
      filteredDeals.map((d) => [
        d.dealNumber,
        d.allotmentNumber || '',
        d.clientName,
        d.clientPhone,
        d.propertyOrUnitTitle,
        d.stage,
        d.bbaStatus || 'Pending',
        d.dealValue,
        d.totalPaid || 0,
        d.currency,
        d.agentName,
        d.channelPartnerName || ''
      ])
    );
    showToast('Exported safe Bookings & BBA CSV.');
  };

  return (
    <div className="p-4 sm:p-6 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
            <Briefcase className="w-6 h-6 text-emerald-500 shrink-0" />
            Bookings Pipeline, Allotment Letters &amp; BBA Desk
          </h1>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
            Kanban Closing Stages · Statutory Form-A Allotments · Counter-Offer Ledger &amp; Linked Demands
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className={RE_PILL_BAR}>
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                viewMode === 'kanban' ? RE_PILL_ACTIVE : RE_PILL_IDLE
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Kanban
            </button>
            <button
              type="button"
              onClick={() => setViewMode('ledger')}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                viewMode === 'ledger' ? RE_PILL_ACTIVE : RE_PILL_IDLE
              }`}
            >
              <List className="w-3.5 h-3.5" /> Ledger
            </button>
          </div>
          <button type="button" onClick={handleExportCsv} className={RE_BTN_SECONDARY}>
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button type="button" onClick={openCreateModal} className={RE_BTN_PRIMARY}>
            <Plus className="w-3.5 h-3.5" /> New Booking Deal
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className={`${RE_SURFACE} p-3.5 flex flex-col sm:flex-row gap-3`}>
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search deal #, allotment #, client, unit or RM..."
            className={`${RE_INPUT} pl-9`}
          />
        </div>
        <select
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value)}
          className={`${RE_INPUT} sm:w-48`}
        >
          <option value="all">All Deal Stages</option>
          {STAGES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
          <option value="Closed Lost">Closed Lost</option>
        </select>
      </div>

      {loading ? (
        <div className={`${RE_CARD} h-72 animate-pulse`} />
      ) : filteredDeals.length === 0 ? (
        <ReEmptyState
          icon={<Briefcase className="w-5 h-5" />}
          title="No booking deals match filters"
          description="Create a booking deal or convert a qualified lead from Sales Leads CRM."
          action={
            <button type="button" onClick={openCreateModal} className={RE_BTN_PRIMARY}>
              <Plus className="w-3.5 h-3.5" /> Create Booking Deal
            </button>
          }
        />
      ) : viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {STAGES.filter((s) => stageFilter === 'all' || stageFilter === s).map((stage) => {
            const items = filteredDeals.filter((d) => d.stage === stage);
            const inrTotal = items
              .filter((d) => d.currency !== 'AED')
              .reduce((acc, d) => acc + (d.dealValue || 0), 0);
            const aedTotal = items
              .filter((d) => d.currency === 'AED')
              .reduce((acc, d) => acc + (d.dealValue || 0), 0);
            const stageLabel =
              inrTotal > 0 && aedTotal > 0
                ? `${formatCompactMoney(inrTotal, 'INR')} · ${formatCompactMoney(aedTotal, 'AED')}`
                : aedTotal > 0
                ? formatCompactMoney(aedTotal, 'AED')
                : formatCompactMoney(inrTotal, 'INR');
            return (
              <div key={stage} className={`${RE_SURFACE} p-3.5 flex flex-col gap-3`}>
                <div className="flex items-center justify-between gap-2 px-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs font-bold text-slate-900 dark:text-white truncate">{stage}</span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/[0.08] text-[10px] font-bold text-slate-600 dark:text-zinc-300 shrink-0">
                      {items.length}
                    </span>
                  </div>
                  <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                    {stageLabel}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {items.length === 0 ? (
                    <div className="p-6 text-center text-[11px] text-slate-400 dark:text-zinc-500 border border-dashed border-slate-200 dark:border-white/[0.08] rounded-xl">
                      No deals in {stage}
                    </div>
                  ) : (
                    items.map((d) => {
                      const paidPct = d.dealValue > 0 ? ((d.totalPaid || 0) / d.dealValue) * 100 : 0;
                      const preBbaWarn = d.bbaStatus !== 'Executed' && paidPct > 10;
                      const tokenMs = d.tokenExpiresAt ? new Date(d.tokenExpiresAt).getTime() - Date.now() : null;
                      const tokenDays = tokenMs !== null ? Math.ceil(tokenMs / 86400000) : null;
                      const verifiedCount = d.legalClearanceSummary?.verifiedCount ?? 0;
                      const totalLegal = d.legalClearanceSummary?.totalRequired ?? 0;
                      return (
                      <div key={d._id} className={`${RE_CARD} p-3.5 space-y-2.5`}>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-500 dark:text-zinc-400">
                              <span>{d.dealNumber}</span>
                              {d.allotmentNumber && (
                                <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                                  · {d.allotmentNumber}
                                </span>
                              )}
                            </div>
                            <h4 className="text-xs font-bold text-slate-900 dark:text-white mt-0.5 truncate">
                              {d.clientName}
                            </h4>
                            <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                              {d.propertyOrUnitTitle}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => openEditModal(d)}
                            aria-label={`Edit ${d.dealNumber}`}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {(preBbaWarn || tokenDays !== null || totalLegal > 0) && (
                          <div className="text-[10.5px] space-y-0.5 text-slate-600 dark:text-zinc-300">
                            {preBbaWarn && (
                              <p className="font-semibold text-amber-600 dark:text-amber-400">
                                RERA 10% Pre-BBA Cap Alert ({paidPct.toFixed(1)}% paid before BBA)
                              </p>
                            )}
                            {tokenDays !== null && (
                              <p className={tokenDays < 0 ? 'font-semibold text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-zinc-400'}>
                                {tokenDays < 0
                                  ? `Token expired ${Math.abs(tokenDays)}d ago`
                                  : `Token hold: ${tokenDays}d remaining`}
                              </p>
                            )}
                            {totalLegal > 0 && (
                              <p className="text-slate-500 dark:text-zinc-400">
                                Legal Clearance: {verifiedCount}/{totalLegal} verified
                              </p>
                            )}
                          </div>
                        )}

                        <div className="flex items-center justify-between text-xs pt-1">
                          <span className="font-extrabold text-slate-900 dark:text-white">
                            {formatCompactMoney(d.dealValue, d.currency)}
                          </span>
                          <span className="text-[10px] text-slate-500 dark:text-zinc-400 flex items-center gap-1">
                            <UserCheck className="w-3 h-3" /> {d.agentName}
                          </span>
                        </div>

                        <div className="pt-2 border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => openDealInspection(d)}
                            className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                          >
                            Allotment &amp; Room
                          </button>
                          {d.stage !== 'Closed Won' && (
                            <button
                              type="button"
                              onClick={() => handleAdvanceStage(d)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-500/15 text-slate-700 hover:text-emerald-700 dark:bg-white/[0.06] dark:text-zinc-200 dark:hover:text-emerald-400 text-[10px] font-bold transition-colors cursor-pointer"
                            >
                              Advance <ArrowRight className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className={`${RE_CARD} overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-white/[0.08] bg-slate-50/70 dark:bg-[#121216] text-[10px] uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  <th className="py-3 px-4 font-bold">Deal / Allotment #</th>
                  <th className="py-3 px-4 font-bold">Buyer &amp; Unit</th>
                  <th className="py-3 px-4 font-bold">Stage</th>
                  <th className="py-3 px-4 font-bold">BBA</th>
                  <th className="py-3 px-4 font-bold text-right">Deal Value</th>
                  <th className="py-3 px-4 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                {filteredDeals.map((d) => (
                  <tr key={d._id} className="hover:bg-slate-50/60 dark:hover:bg-white/[0.02]">
                    <td className="py-3 px-4">
                      <p className="font-mono font-bold text-slate-900 dark:text-white">{d.dealNumber}</p>
                      {d.allotmentNumber && (
                        <p className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400">
                          {d.allotmentNumber}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-bold text-slate-800 dark:text-zinc-100">{d.clientName}</p>
                      <p className="text-[10px] text-slate-500 dark:text-zinc-400">{d.propertyOrUnitTitle}</p>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-[10px] font-bold">
                        {d.stage}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-zinc-300">
                      <span>{d.bbaStatus || 'Pending'}</span>
                      {d.dealValue > 0 && d.bbaStatus !== 'Executed' && ((d.totalPaid || 0) / d.dealValue) * 100 > 10 && (
                        <p className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                          &gt;10% Pre-BBA Cap
                        </p>
                      )}
                      {d.legalClearanceSummary?.totalRequired ? (
                        <p className="text-[10px] text-slate-500 dark:text-zinc-400">
                          Legal {d.legalClearanceSummary.verifiedCount}/{d.legalClearanceSummary.totalRequired}
                        </p>
                      ) : null}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-slate-900 dark:text-white">
                      {formatMoney(d.dealValue, d.currency)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button type="button" onClick={() => openDealInspection(d)} className={RE_BTN_SECONDARY}>
                          Deal Room
                        </button>
                        <button type="button" onClick={() => openEditModal(d)} className={RE_BTN_SECONDARY}>
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={(e) => setDeleteTarget({ item: d, anchorEl: e.currentTarget })}
                          className="p-1.5 rounded-lg border border-rose-200/80 dark:border-rose-500/25 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit Deal Modal */}
      <ReModal
        open={dealModalOpen}
        onClose={() => setDealModalOpen(false)}
        title={editingDeal ? `Edit Deal · ${editingDeal.dealNumber}` : 'Create Booking Deal'}
        subtitle="RERA Booking Sheet & Commission Allocation"
        footer={
          <>
            <button type="button" onClick={() => setDealModalOpen(false)} className={RE_BTN_SECONDARY}>
              Cancel
            </button>
            <button type="submit" form="deal-form" disabled={savingDeal} className={RE_BTN_PRIMARY}>
              {savingDeal ? 'Saving...' : editingDeal ? 'Save Deal' : 'Create Deal'}
            </button>
          </>
        }
      >
        <form id="deal-form" onSubmit={handleSaveDeal} className="space-y-3">
          {!editingDeal && clientOptions.length > 0 && (
            <div>
              <label className={RE_LABEL}>Pick from Existing Client (Optional)</label>
              <select
                value={selectedLeadId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedLeadId(id);
                  const match = clientOptions.find((c) => c._id === id);
                  if (match) {
                    const proj = match.interestedProject || dealForm.projectName;
                    setDealForm((prev) => ({
                      ...prev,
                      clientName: match.name,
                      clientPhone: match.phone,
                      clientEmail: match.email || '',
                      projectName: proj,
                      propertyOrUnitTitle: `${proj} · ${match.preferredType || 'Unit'}`,
                      dealValue: match.budgetMax || match.budgetMin || prev.dealValue,
                      tokenAmount: match.eoiAmount || prev.tokenAmount,
                      agentName: match.assignedAgentName || prev.agentName
                    }));
                  }
                }}
                className={RE_INPUT}
              >
                <option value="">Manual entry or pick client...</option>
                {clientOptions.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name} ({c.phone}){c.interestedProject ? ` · ${c.interestedProject}` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={RE_LABEL}>Deal Reference #</label>
              <input
                type="text"
                value={dealForm.dealNumber}
                onChange={(e) => setDealForm({ ...dealForm, dealNumber: e.target.value })}
                className={RE_INPUT}
                required
              />
            </div>
            <div>
              <label className={RE_LABEL}>Closing Stage</label>
              <select
                value={dealForm.stage}
                onChange={(e) => setDealForm({ ...dealForm, stage: e.target.value as RealEstateDeal['stage'] })}
                className={RE_INPUT}
              >
                {STAGES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
                <option value="Closed Lost">Closed Lost</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={RE_LABEL}>Buyer Full Name *</label>
              <input
                type="text"
                required
                value={dealForm.clientName}
                onChange={(e) => setDealForm({ ...dealForm, clientName: e.target.value })}
                className={RE_INPUT}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Buyer Phone *</label>
              <input
                type="text"
                required
                value={dealForm.clientPhone}
                onChange={(e) => setDealForm({ ...dealForm, clientPhone: e.target.value })}
                className={RE_INPUT}
              />
            </div>
          </div>

          <div>
            <label className={RE_LABEL}>Project &amp; Unit Title *</label>
            <input
              type="text"
              required
              placeholder="e.g. Skyline Elysium · Unit A-2401 (3BHK Sea View)"
              value={dealForm.propertyOrUnitTitle}
              onChange={(e) => setDealForm({ ...dealForm, propertyOrUnitTitle: e.target.value })}
              className={RE_INPUT}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className={RE_LABEL}>Deal Value</label>
              <input
                type="number"
                min={1000}
                value={dealForm.dealValue}
                onChange={(e) => setDealForm({ ...dealForm, dealValue: Number(e.target.value) })}
                className={RE_INPUT}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Paid So Far</label>
              <input
                type="number"
                min={0}
                value={dealForm.totalPaid}
                onChange={(e) => setDealForm({ ...dealForm, totalPaid: Number(e.target.value) })}
                className={RE_INPUT}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Jurisdiction</label>
              <input
                type="text"
                readOnly
                value="India (INR ₹)"
                className={`${RE_INPUT} opacity-80`}
              />
            </div>
            <div>
              <label className={RE_LABEL}>CP Slab %</label>
              <input
                type="number"
                step={0.1}
                min={0}
                max={25}
                value={dealForm.commissionPercentage}
                onChange={(e) => setDealForm({ ...dealForm, commissionPercentage: Number(e.target.value) })}
                className={RE_INPUT}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={RE_LABEL}>Token Amount (₹)</label>
              <input
                type="number"
                min={0}
                value={dealForm.tokenAmount}
                onChange={(e) => setDealForm({ ...dealForm, tokenAmount: Number(e.target.value) })}
                className={RE_INPUT}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Token Hold Expiry</label>
              <input
                type="date"
                value={dealForm.tokenExpiresAt}
                onChange={(e) => setDealForm({ ...dealForm, tokenExpiresAt: e.target.value })}
                className={RE_INPUT}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={RE_LABEL}>Closing RM Name</label>
              <input
                type="text"
                list="deal-staff-list"
                value={dealForm.agentName}
                onChange={(e) => setDealForm({ ...dealForm, agentName: e.target.value })}
                className={RE_INPUT}
              />
              <datalist id="deal-staff-list">
                {staffList.map((s) => (
                  <option key={s.id} value={s.name} />
                ))}
              </datalist>
            </div>
            <div>
              <label className={RE_LABEL}>Channel Partner (Optional)</label>
              <input
                type="text"
                value={dealForm.channelPartnerName}
                onChange={(e) => setDealForm({ ...dealForm, channelPartnerName: e.target.value })}
                className={RE_INPUT}
              />
            </div>
          </div>

          {complianceAlert && (
            <div className="p-3 rounded-xl border border-amber-500/35 bg-amber-500/10 space-y-2">
              <p className="text-xs font-bold text-amber-800 dark:text-amber-300">
                Compliance Guard Blocked Action
              </p>
              <ul className="text-[11px] text-amber-900 dark:text-amber-200 list-disc pl-4 space-y-0.5">
                {complianceAlert.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => void complianceAlert.onRetry()}
                  className={RE_BTN_PRIMARY}
                >
                  {complianceAlert.retryLabel}
                </button>
              </div>
            </div>
          )}
        </form>
      </ReModal>

      {/* Deal Room, Allotment, Offers & Demands Inspection Modal */}
      <ReModal
        open={Boolean(activeDeal)}
        onClose={() => setActiveDeal(null)}
        title={`Deal Room · ${activeDeal?.dealNumber}`}
        subtitle={`${activeDeal?.clientName} · ${activeDeal?.propertyOrUnitTitle}`}
        maxWidthClass="max-w-2xl"
        footer={
          activeDeal && (
            <>
              <button type="button" onClick={(e) => setDeleteTarget({ item: activeDeal, anchorEl: e.currentTarget })} className="mr-auto text-xs font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer">
                Delete Deal
              </button>
              <button type="button" onClick={() => handlePrintAllotment(activeDeal)} className={RE_BTN_SECONDARY}>
                <Printer className="w-3.5 h-3.5" /> Print Allotment
              </button>
              <button
                type="button"
                disabled={submittingAction}
                onClick={() => handleGenerateAllotment(activeDeal, false)}
                className={RE_BTN_SECONDARY}
              >
                <FileCheck2 className="w-3.5 h-3.5 text-emerald-500" /> Issue Allotment
              </button>
              <button
                type="button"
                disabled={submittingAction}
                onClick={() => handleGenerateAllotment(activeDeal, true)}
                className={RE_BTN_PRIMARY}
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> Execute BBA
              </button>
            </>
          )
        }
      >
        {activeDeal && (
          <div className="space-y-4">
            {complianceAlert && (
              <div className="p-3 rounded-xl border border-amber-500/35 bg-amber-500/10 space-y-2">
                <p className="text-xs font-bold text-amber-800 dark:text-amber-300">
                  Compliance Guard Blocked Transition
                </p>
                <ul className="text-[11px] text-amber-900 dark:text-amber-200 list-disc pl-4 space-y-0.5">
                  {complianceAlert.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setComplianceAlert(null)}
                    className={RE_BTN_SECONDARY}
                  >
                    Dismiss
                  </button>
                  <button
                    type="button"
                    onClick={() => void complianceAlert.onRetry()}
                    className={RE_BTN_PRIMARY}
                  >
                    {complianceAlert.retryLabel}
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-[#111216] border border-slate-200/70 dark:border-white/[0.06]">
              <div>
                <p className="text-[10px] text-slate-500 dark:text-zinc-400">Agreement Value</p>
                <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {formatCompactMoney(activeDeal.dealValue, activeDeal.currency)}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-500 dark:text-zinc-400">Collected</p>
                <p className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                  {formatCompactMoney(activeDeal.totalPaid || 0, activeDeal.currency)}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-500 dark:text-zinc-400">Allotment #</p>
                <p className="text-xs font-mono font-bold text-slate-900 dark:text-white mt-0.5">
                  {activeDeal.allotmentNumber || 'Pending Issue'}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-500 dark:text-zinc-400">BBA &amp; Legal Clearance</p>
                <p className="text-xs font-bold text-sky-600 dark:text-sky-400 mt-0.5">
                  {activeDeal.bbaStatus || 'Pending'}
                  {activeDeal.legalClearanceSummary?.totalRequired
                    ? ` · ${activeDeal.legalClearanceSummary.verifiedCount}/${activeDeal.legalClearanceSummary.totalRequired}`
                    : ''}
                </p>
              </div>
            </div>

            {activeDeal.dealValue > 0 &&
              activeDeal.bbaStatus !== 'Executed' &&
              ((activeDeal.totalPaid || 0) / activeDeal.dealValue) * 100 > 10 && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-800 dark:text-amber-300">
                  <strong>RERA Section 13 Notice:</strong> Collected receipts represent{' '}
                  {(((activeDeal.totalPaid || 0) / activeDeal.dealValue) * 100).toFixed(1)}% of agreement value prior to registered Builder-Buyer Agreement execution.
                </div>
              )}

            {(activeDeal.legalChecklist && activeDeal.legalChecklist.length > 0) && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-800 dark:text-zinc-200">
                  Legal Due-Diligence Checklist
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto">
                  {activeDeal.legalChecklist.map((doc) => (
                    <label
                      key={doc.docKey}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#16161b] border border-slate-200/70 dark:border-white/[0.06] text-xs cursor-pointer"
                    >
                      <span className="text-slate-700 dark:text-zinc-200 truncate">
                        {doc.label}
                        {doc.required ? ' *' : ''}
                      </span>
                      <input
                        type="checkbox"
                        checked={doc.status === 'Verified'}
                        onChange={async (e) => {
                          const nextStatus = e.target.checked ? 'Verified' : 'Pending';
                          const updatedList = (activeDeal.legalChecklist || []).map((item) =>
                            item.docKey === doc.docKey ? { ...item, status: nextStatus } : item
                          );
                          try {
                            const res = await apiClient<{ success: boolean; deal: RealEstateDeal }>(
                              `/api/real-estate/deals/${activeDeal._id}/compliance`,
                              {
                                method: 'PATCH',
                                body: JSON.stringify({ legalChecklist: updatedList })
                              }
                            );
                            if (res?.deal) {
                              setActiveDeal(res.deal);
                              setDeals((prev) => prev.map((d) => (d._id === res.deal._id ? res.deal : d)));
                            }
                          } catch (err) {
                            showToast(extractErrorMessage(err, 'Failed to update legal check.'), 'error');
                          }
                        }}
                      />
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* Counter-Offer Log */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-slate-800 dark:text-zinc-200">
                Formal Offers &amp; Negotiation Ledger ({activeDeal.offers?.length || 0})
              </h4>
              <form onSubmit={handleAddOffer} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <select
                  value={offeredBy}
                  onChange={(e) => setOfferedBy(e.target.value as 'Buyer' | 'Developer')}
                  className={RE_INPUT}
                >
                  <option value="Buyer">Buyer Offer</option>
                  <option value="Developer">Developer Counter</option>
                </select>
                <input
                  type="number"
                  value={offerAmount}
                  onChange={(e) => setOfferAmount(e.target.value)}
                  placeholder="Amount"
                  className={RE_INPUT}
                  required
                />
                <input
                  type="text"
                  value={offerTerms}
                  onChange={(e) => setOfferTerms(e.target.value)}
                  placeholder="Terms (e.g. 20:80 + Floor Rise Waiver)"
                  className={RE_INPUT}
                />
                <button type="submit" disabled={submittingAction} className={RE_BTN_PRIMARY}>
                  Log Offer
                </button>
              </form>

              {(activeDeal.offers || []).length > 0 && (
                <div className="max-h-32 overflow-y-auto space-y-1.5 pt-1">
                  {activeDeal.offers.map((off, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#16161b] border border-slate-200/70 dark:border-white/[0.06] text-xs"
                    >
                      <div>
                        <span className="font-bold text-slate-800 dark:text-zinc-100">{off.offeredBy}</span>
                        <span className="text-slate-500 dark:text-zinc-400 ml-2">{off.terms || 'Standard'}</span>
                      </div>
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">
                        {formatCompactMoney(off.amount, activeDeal.currency)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Linked Demand Notices */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-slate-800 dark:text-zinc-200 flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5 text-emerald-500" />
                Linked Payment Demands ({dealDemands.length})
              </h4>
              {loadingDemands ? (
                <p className="text-xs text-slate-400">Loading linked demands...</p>
              ) : dealDemands.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  No demand notices issued specifically against {activeDeal.dealNumber} yet. Issue batch milestone demands from Construction or Deal Room Escrow Vault.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {dealDemands.map((dm) => (
                    <div
                      key={dm._id}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#16161b] border border-slate-200/70 dark:border-white/[0.06] text-xs"
                    >
                      <div>
                        <span className="font-mono font-bold text-slate-900 dark:text-white">{dm.demandNumber}</span>
                        <span className="text-slate-500 dark:text-zinc-400 ml-2">{dm.milestoneName}</span>
                      </div>
                      <div className="text-right">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {formatMoney(dm.totalDue, dm.currency)}
                        </span>
                        <span className="ml-2 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                          {dm.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </ReModal>

      <ReConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Booking Deal"
        description={`Remove booking "${deleteTarget?.item.dealNumber}" for ${deleteTarget?.item.clientName}? Any locked unit will return to Available unless already Sold.`}
        confirmLabel="Delete Deal"
        destructive
        loading={deleting}
        anchorEl={deleteTarget?.anchorEl ?? null}
        onConfirm={handleDeleteDeal}
        onCancel={() => setDeleteTarget(null)}
      />

      <ReToastBanner toast={toast} onClose={clearToast} />
    </div>
  );
};
