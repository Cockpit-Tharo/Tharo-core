'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiClient } from '@/lib/api';
import { Customer } from '@/types';
import { RealEstateLead, RealEstateProject, RealEstateUnit } from '@/types/realEstate';
import {
  Briefcase,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Download,
  Edit3,
  LayoutGrid,
  List,
  MessageSquare,
  Phone,
  Plus,
  Printer,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserPlus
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
  escapeHtml,
  exportSafeCsv,
  extractErrorMessage,
  formatCompactMoney,
  formatMoney,
  openPrintableHtml
} from '../shared/realEstateUtils';

interface RealEstateLeadsViewProps {
  onSelectCustomer?: (customer: Customer) => void;
  onNavigateToChats?: () => void;
}

const LEAD_STAGES: RealEstateLead['stage'][] = [
  'New',
  'Contacted',
  'Site Visit Scheduled',
  'Visited',
  'Negotiation',
  'Booked',
  'Lost'
];

const LEAD_SOURCES: RealEstateLead['source'][] = [
  'Meta Ads',
  'Google Ads',
  'PropertyFinder',
  '99acres',
  'MagicBricks',
  'Bayut',
  'Channel Partner',
  'Dynamic Micro-Listing',
  'Website',
  'Walk-in',
  'Referral'
];

export const RealEstateLeadsView: React.FC<RealEstateLeadsViewProps> = ({
  onSelectCustomer,
  onNavigateToChats
}) => {
  const { toast, showToast, clearToast } = useReToast();
  const [leads, setLeads] = useState<RealEstateLead[]>([]);
  const [projects, setProjects] = useState<RealEstateProject[]>([]);
  const [units, setUnits] = useState<RealEstateUnit[]>([]);
  const [loading, setLoading] = useState(true);

  const [viewMode, setViewMode] = useState<'table' | 'kanban'>('table');
  const [searchTerm, setSearchTerm] = useState('');
  const [stageFilter, setStageFilter] = useState('all');
  const [countryFilter, setCountryFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');

  // Create/Edit Lead Modal
  const [leadModalOpen, setLeadModalOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<RealEstateLead | null>(null);
  const [savingLead, setSavingLead] = useState(false);
  const [formName, setFormName] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formCountry, setFormCountry] = useState<'IN' | 'AE' | 'GLOBAL'>('IN');
  const [formSource, setFormSource] = useState<RealEstateLead['source']>('Meta Ads');
  const [formStage, setFormStage] = useState<RealEstateLead['stage']>('New');
  const [formType, setFormType] = useState<RealEstateLead['preferredType']>('Apartment');
  const [formBudgetMin, setFormBudgetMin] = useState(15000000);
  const [formBudgetMax, setFormBudgetMax] = useState(35000000);
  const [formLocations, setFormLocations] = useState('Worli, BKC');
  const [formProject, setFormProject] = useState('');
  const [formCpName, setFormCpName] = useState('');
  const [formAgent, setFormAgent] = useState('Aarav Mehta');
  const [formNotes, setFormNotes] = useState('');

  // Activity & EOI Token Modal
  const [activityLead, setActivityLead] = useState<RealEstateLead | null>(null);
  const [activityType, setActivityType] = useState<
    'Note' | 'Call' | 'WhatsApp' | 'Site Visit' | 'EOI Token'
  >('Call');
  const [activitySummary, setActivitySummary] = useState('');
  const [eoiAmount, setEoiAmount] = useState(500000);
  const [eoiReceipt, setEoiReceipt] = useState('');
  const [savingActivity, setSavingActivity] = useState(false);

  // Schedule Visit Quick Modal
  const [visitLead, setVisitLead] = useState<RealEstateLead | null>(null);
  const [visitProperty, setVisitProperty] = useState('Skyline Elysium Experience Centre');
  const [visitDateTime, setVisitDateTime] = useState('');
  const [visitDriver, setVisitDriver] = useState('Mercedes V-Class · Chauffeur #12');
  const [savingVisit, setSavingVisit] = useState(false);

  // Convert to Deal Quick Modal
  const [convertLead, setConvertLead] = useState<RealEstateLead | null>(null);
  const [convertUnitId, setConvertUnitId] = useState('');
  const [convertTitle, setConvertTitle] = useState('');
  const [convertValue, setConvertValue] = useState(35000000);
  const [convertPaid, setConvertPaid] = useState(1000000);
  const [converting, setConverting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<{
    item: RealEstateLead;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchData = useCallback(async (showSpinner = true) => {
    try {
      if (showSpinner) setLoading(true);
      const [leadRes, prjRes, unitRes] = await Promise.all([
        apiClient<{ success: boolean; leads: RealEstateLead[] }>('/api/real-estate/leads'),
        apiClient<{ success: boolean; projects: RealEstateProject[] }>('/api/real-estate/projects').catch(() => ({
          success: true,
          projects: [] as RealEstateProject[]
        })),
        apiClient<{ success: boolean; units: RealEstateUnit[] }>('/api/real-estate/inventory').catch(() => ({
          success: true,
          units: [] as RealEstateUnit[]
        }))
      ]);
      if (leadRes?.leads) setLeads(leadRes.leads);
      if (prjRes?.projects) setProjects(prjRes.projects);
      if (unitRes?.units) setUnits(unitRes.units);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load CRM leads.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void Promise.resolve().then(() => fetchData(false));
  }, [fetchData]);

  const filteredLeads = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return leads.filter((l) => {
      if (stageFilter !== 'all' && l.stage !== stageFilter) return false;
      if (countryFilter !== 'all' && l.country !== countryFilter) return false;
      if (sourceFilter !== 'all' && l.source !== sourceFilter) return false;
      if (q) {
        const hay = `${l.name} ${l.phone} ${l.email || ''} ${(l.preferredLocations || []).join(' ')} ${l.interestedProject || ''} ${l.channelPartnerName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [leads, stageFilter, countryFilter, sourceFilter, searchTerm]);

  const openCreateModal = () => {
    setEditingLead(null);
    setFormName('');
    setFormPhone('');
    setFormEmail('');
    setFormCountry('IN');
    setFormSource('Meta Ads');
    setFormStage('New');
    setFormType('Apartment');
    setFormBudgetMin(15000000);
    setFormBudgetMax(35000000);
    setFormLocations('Worli, BKC');
    setFormProject(projects[0]?.name || 'Skyline Elysium Towers');
    setFormCpName('');
    setFormAgent('Aarav Mehta');
    setFormNotes('');
    setLeadModalOpen(true);
  };

  const openEditModal = (lead: RealEstateLead) => {
    setEditingLead(lead);
    setFormName(lead.name);
    setFormPhone(lead.phone);
    setFormEmail(lead.email || '');
    setFormCountry(lead.country);
    setFormSource(lead.source);
    setFormStage(lead.stage);
    setFormType(lead.preferredType);
    setFormBudgetMin(lead.budgetMin || 0);
    setFormBudgetMax(lead.budgetMax || 0);
    setFormLocations((lead.preferredLocations || []).join(', '));
    setFormProject(lead.interestedProject || '');
    setFormCpName(lead.channelPartnerName || '');
    setFormAgent(lead.assignedAgentName || 'Aarav Mehta');
    setFormNotes(lead.notes || '');
    setLeadModalOpen(true);
  };

  const handleSaveLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formPhone.trim()) {
      showToast('Lead name and phone are required.', 'error');
      return;
    }
    try {
      setSavingLead(true);
      const currency = formCountry === 'AE' ? 'AED' : 'INR';
      const payload = {
        name: formName.trim(),
        phone: formPhone.trim(),
        email: formEmail.trim() || undefined,
        country: formCountry,
        source: formSource,
        stage: formStage,
        preferredType: formType,
        budgetMin: Math.max(0, Number(formBudgetMin)),
        budgetMax: Math.max(Number(formBudgetMin), Number(formBudgetMax)),
        currency,
        preferredLocations: formLocations
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        interestedProject: formProject.trim() || undefined,
        channelPartnerName: formCpName.trim() || undefined,
        assignedAgentName: formAgent.trim() || 'Sales Desk',
        notes: formNotes.trim() || undefined
      };
      if (editingLead) {
        const res = await apiClient<{ success: boolean; lead: RealEstateLead }>(
          `/api/real-estate/leads/${editingLead._id}`,
          { method: 'PUT', body: JSON.stringify(payload) }
        );
        if (res?.lead) setLeads((prev) => prev.map((l) => (l._id === editingLead._id ? res.lead : l)));
        showToast(`Updated lead "${payload.name}".`);
      } else {
        const res = await apiClient<{ success: boolean; lead: RealEstateLead }>('/api/real-estate/leads', {
          method: 'POST',
          body: JSON.stringify({ ...payload, score: 78, slaStatus: 'healthy' })
        });
        if (res?.lead) setLeads((prev) => [res.lead, ...prev]);
        showToast(`Captured buyer inquiry "${payload.name}".`);
      }
      setLeadModalOpen(false);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to save lead.'), 'error');
    } finally {
      setSavingLead(false);
    }
  };

  const handleStageChange = async (leadId: string, newStage: RealEstateLead['stage']) => {
    try {
      const res = await apiClient<{ success: boolean; lead: RealEstateLead }>(
        `/api/real-estate/leads/${leadId}`,
        { method: 'PUT', body: JSON.stringify({ stage: newStage }) }
      );
      if (res?.lead) {
        setLeads((prev) => prev.map((l) => (l._id === leadId ? res.lead : l)));
      }
      showToast(`Moved lead to "${newStage}".`);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to update stage.'), 'error');
    }
  };

  const openActivityModal = (lead: RealEstateLead) => {
    setActivityLead(lead);
    setActivityType('Call');
    setActivitySummary('');
    setEoiAmount(500000);
    setEoiReceipt(`EOI-${lead.phone.replace(/\D/g, '').slice(-6) || '1001'}`);
  };

  const handleLogActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activityLead || !activitySummary.trim()) {
      showToast('Activity summary note is required.', 'error');
      return;
    }
    try {
      setSavingActivity(true);
      const res = await apiClient<{ success: boolean; lead: RealEstateLead }>(
        `/api/real-estate/leads/${activityLead._id}/activity`,
        {
          method: 'POST',
          body: JSON.stringify({
            type: activityType,
            summary: activitySummary.trim(),
            eoiAmount: activityType === 'EOI Token' ? Number(eoiAmount) : undefined,
            eoiReceiptNumber: activityType === 'EOI Token' ? eoiReceipt.trim() : undefined
          })
        }
      );
      if (res?.lead) {
        setLeads((prev) => prev.map((l) => (l._id === activityLead._id ? res.lead : l)));
        setActivityLead(res.lead);
        setActivitySummary('');
      }
      showToast(
        activityType === 'EOI Token'
          ? `Recorded EOI Token receipt for ${activityLead.name}!`
          : `Logged ${activityType} interaction.`
      );
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to log lead activity.'), 'error');
    } finally {
      setSavingActivity(false);
    }
  };

  const handlePrintEoiReceipt = (lead: RealEstateLead) => {
    const ok = openPrintableHtml(
      `EOI Token Receipt · ${lead.eoiReceiptNumber || lead.name}`,
      `<div class="doc-header">
        <div>
          <div class="doc-brand">EXPRESSION OF INTEREST (EOI) RECEIPT</div>
          <div class="doc-sub">Receipt #: ${escapeHtml(lead.eoiReceiptNumber || 'EOI-PROVISIONAL')} · ${escapeHtml(lead.interestedProject || 'Priority Allotment Queue')}</div>
        </div>
        <div class="doc-meta"><div>Date: ${escapeHtml(new Date().toLocaleDateString())}</div></div>
      </div>
      <div class="grid-2">
        <div><strong>Applicant:</strong> ${escapeHtml(lead.name)}</div>
        <div><strong>Phone:</strong> ${escapeHtml(lead.phone)}</div>
        <div><strong>Preferred Config:</strong> ${escapeHtml(lead.preferredType)} (${escapeHtml((lead.preferredLocations || []).join(', '))})</div>
        <div><strong>RM / CP Attribution:</strong> ${escapeHtml(lead.assignedAgentName || 'Direct Desk')}${lead.channelPartnerName ? ` (${escapeHtml(lead.channelPartnerName)})` : ''}</div>
      </div>
      <table>
        <thead><tr><th>Description</th><th class="text-right">Token Amount</th></tr></thead>
        <tbody>
          <tr class="total-row"><td>Refundable Priority Token / EOI Deposit</td><td class="text-right">${escapeHtml(formatMoney(lead.eoiAmount || 0, lead.currency))}</td></tr>
        </tbody>
      </table>`
    );
    if (!ok) showToast('Popup blocked — enable popups to print EOI receipt.', 'info');
  };

  const openVisitModal = (lead: RealEstateLead) => {
    setVisitLead(lead);
    setVisitProperty(
      lead.interestedProject
        ? `${lead.interestedProject} Experience Centre`
        : projects[0]
        ? `${projects[0].name} Experience Centre`
        : 'Skyline Elysium Experience Centre'
    );
    setVisitDateTime(new Date(Date.now() + 86400000).toISOString().slice(0, 16));
    setVisitDriver('Mercedes V-Class · Chauffeur #12');
  };

  const handleScheduleVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visitLead) return;
    try {
      setSavingVisit(true);
      await apiClient('/api/real-estate/site-visits', {
        method: 'POST',
        body: JSON.stringify({
          clientName: visitLead.name,
          clientPhone: visitLead.phone,
          projectNameOrProperty: visitProperty,
          agentName: visitLead.assignedAgentName || 'Relationship Manager',
          driverAssigned: visitDriver,
          cabPickupLocation: (visitLead.preferredLocations || [])[0] || 'Client Residence',
          scheduledAt: visitDateTime ? new Date(visitDateTime).toISOString() : new Date(Date.now() + 86400000).toISOString(),
          status: 'Scheduled'
        })
      });
      await handleStageChange(visitLead._id, 'Site Visit Scheduled');
      setVisitLead(null);
      showToast(`Scheduled site visit for ${visitLead.name}.`);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to schedule site visit.'), 'error');
    } finally {
      setSavingVisit(false);
    }
  };

  const openConvertModal = (lead: RealEstateLead) => {
    const avail = units.filter((u) => u.status === 'Available' || u.status === 'Held');
    const firstUnit = avail[0];
    setConvertLead(lead);
    setConvertUnitId(firstUnit?._id || '');
    setConvertTitle(
      firstUnit
        ? `${firstUnit.projectName} · Unit ${firstUnit.unitNumber} (${firstUnit.unitType})`
        : `${lead.interestedProject || 'Skyline Elysium'} · ${lead.preferredType}`
    );
    setConvertValue(firstUnit?.totalAgreementValue || lead.budgetMax || 35000000);
    setConvertPaid(lead.eoiAmount || 500000);
  };

  const handleConvertToDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!convertLead) return;
    try {
      setConverting(true);
      await apiClient('/api/real-estate/deals', {
        method: 'POST',
        body: JSON.stringify({
          dealNumber: `DL-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 8999)}`,
          clientName: convertLead.name,
          clientPhone: convertLead.phone,
          clientEmail: convertLead.email,
          agentName: convertLead.assignedAgentName || 'Closing Manager',
          channelPartnerName: convertLead.channelPartnerName,
          unitId: convertUnitId || undefined,
          propertyOrUnitTitle: convertTitle,
          dealType: 'Off-Plan Booking',
          dealValue: Number(convertValue),
          totalPaid: Number(convertPaid),
          commissionPercentage: 2.0,
          currency: convertLead.currency,
          country: convertLead.country,
          stage: 'Token Received',
          expectedCloseDate: new Date(Date.now() + 21 * 86400000).toISOString()
        })
      });
      await handleStageChange(convertLead._id, 'Booked');
      setConvertLead(null);
      showToast(`Converted ${convertLead.name} to active Booking Deal!`);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to convert lead to booking.'), 'error');
    } finally {
      setConverting(false);
    }
  };

  const handleDeleteLead = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget.item;
    try {
      setDeleting(true);
      await apiClient(`/api/real-estate/leads/${target._id}`, { method: 'DELETE' });
      setLeads((prev) => prev.filter((l) => l._id !== target._id));
      setDeleteTarget(null);
      showToast(`Removed lead "${target.name}".`);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to delete lead.'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleExportCsv = () => {
    exportSafeCsv(
      'sales-leads-crm',
      ['Name', 'Phone', 'Email', 'Country', 'Source', 'Stage', 'Score', 'Budget Min', 'Budget Max', 'Currency', 'Preferred Type', 'Project', 'CP Agency', 'EOI Amount', 'RM'],
      filteredLeads.map((l) => [
        l.name,
        l.phone,
        l.email || '',
        l.country,
        l.source,
        l.stage,
        l.score,
        l.budgetMin,
        l.budgetMax,
        l.currency,
        l.preferredType,
        l.interestedProject || '',
        l.channelPartnerName || '',
        l.eoiAmount || 0,
        l.assignedAgentName || ''
      ])
    );
    showToast('Exported safe Sales Leads CSV.');
  };

  return (
    <div className="p-4 sm:p-6 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
            <UserPlus className="w-6 h-6 text-emerald-500 shrink-0" />
            Buyer Inquiries, EOI Tokens &amp; Pre-Sales CRM
          </h1>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
            Omnichannel Source Attribution · SLA Timer Tracking · EOI Token Receipts · 1-Click Deal Conversion
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className={RE_PILL_BAR}>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                viewMode === 'table' ? RE_PILL_ACTIVE : RE_PILL_IDLE
              }`}
            >
              <List className="w-3.5 h-3.5" /> Table
            </button>
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                viewMode === 'kanban' ? RE_PILL_ACTIVE : RE_PILL_IDLE
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Kanban
            </button>
          </div>

          <button type="button" onClick={handleExportCsv} className={RE_BTN_SECONDARY}>
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button type="button" onClick={openCreateModal} className={RE_BTN_PRIMARY}>
            <Plus className="w-3.5 h-3.5" /> Capture Lead
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className={`${RE_SURFACE} p-3.5 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3`}>
        <div className="relative xl:col-span-2">
          <Search className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search buyer name, phone, locality, project, CP..."
            className={`${RE_INPUT} pl-9`}
          />
        </div>
        <select value={stageFilter} onChange={(e) => setStageFilter(e.target.value)} className={RE_INPUT}>
          <option value="all">All Pipeline Stages</option>
          {LEAD_STAGES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
        <select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} className={RE_INPUT}>
          <option value="all">All Lead Sources</option>
          {LEAD_SOURCES.map((src) => (
            <option key={src} value={src}>
              {src}
            </option>
          ))}
        </select>
        <select value={countryFilter} onChange={(e) => setCountryFilter(e.target.value)} className={RE_INPUT}>
          <option value="all">All Markets</option>
          <option value="IN">India (INR)</option>
          <option value="AE">Dubai / UAE (AED)</option>
        </select>
      </div>

      {loading ? (
        <div className={`${RE_CARD} h-72 animate-pulse`} />
      ) : filteredLeads.length === 0 ? (
        <ReEmptyState
          icon={<UserPlus className="w-5 h-5" />}
          title="No buyer inquiries match filters"
          description="Capture walk-ins, portal inquiries, or Channel Partner tagged prospects to manage SLA & site tours."
          action={
            <button type="button" onClick={openCreateModal} className={RE_BTN_PRIMARY}>
              <Plus className="w-3.5 h-3.5" /> Add First Lead
            </button>
          }
        />
      ) : viewMode === 'table' ? (
        <div className={`${RE_CARD} overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-white/[0.08] bg-slate-50/70 dark:bg-[#121216] text-[10px] uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                  <th className="py-3 px-4 font-bold">Prospect &amp; Contact</th>
                  <th className="py-3 px-4 font-bold">Requirement &amp; Project</th>
                  <th className="py-3 px-4 font-bold">Budget &amp; EOI</th>
                  <th className="py-3 px-4 font-bold">Stage &amp; SLA</th>
                  <th className="py-3 px-4 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                {filteredLeads.map((lead) => {
                  const waUrl = buildWhatsAppUrl(
                    lead.phone,
                    `Hi ${lead.name}, following up on your ${lead.preferredType} inquiry${
                      lead.interestedProject ? ` for ${lead.interestedProject}` : ''
                    }.`
                  );
                  return (
                    <tr key={lead._id} className="hover:bg-slate-50/60 dark:hover:bg-white/[0.02]">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 dark:text-white">{lead.name}</span>
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-[10px] font-bold">
                            {lead.score}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400 flex items-center gap-1 mt-0.5">
                          <Phone className="w-3 h-3" /> {lead.phone} · {lead.source}
                        </p>
                      </td>

                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-800 dark:text-zinc-100">
                          {lead.preferredType} {lead.interestedProject ? `· ${lead.interestedProject}` : ''}
                        </p>
                        <p className="text-[10px] text-slate-500 dark:text-zinc-400">
                          {(lead.preferredLocations || []).join(', ') || 'All Micro-Markets'}
                          {lead.channelPartnerName ? ` · CP: ${lead.channelPartnerName}` : ''}
                        </p>
                      </td>

                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900 dark:text-white">
                          {formatCompactMoney(lead.budgetMax, lead.currency)}
                        </p>
                        {lead.eoiAmount ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                            <Sparkles className="w-3 h-3" /> EOI {formatCompactMoney(lead.eoiAmount, lead.currency)}
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400">No EOI yet</span>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <select
                          value={lead.stage}
                          onChange={(e) => handleStageChange(lead._id, e.target.value as RealEstateLead['stage'])}
                          aria-label={`Stage for ${lead.name}`}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#111216] border border-slate-200 dark:border-white/[0.1] text-[11px] font-bold text-slate-800 dark:text-zinc-100 cursor-pointer"
                        >
                          {LEAD_STAGES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                        {lead.slaStatus !== 'healthy' && (
                          <span className="ml-1.5 inline-flex items-center gap-0.5 text-[10px] font-bold text-rose-500">
                            <ShieldAlert className="w-3 h-3" /> {lead.slaStatus}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openActivityModal(lead)}
                            title="Activity Timeline & EOI Token"
                            className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 cursor-pointer"
                          >
                            <ClipboardList className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openVisitModal(lead)}
                            title="Schedule Site Visit"
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-white/[0.1] text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                          >
                            <Calendar className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openConvertModal(lead)}
                            title="Convert to Booking Deal"
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-white/[0.1] text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 cursor-pointer"
                          >
                            <Briefcase className="w-3.5 h-3.5" />
                          </button>
                          {onNavigateToChats ? (
                            <button
                              type="button"
                              onClick={() => {
                                onSelectCustomer?.({
                                  _id: lead._id,
                                  tenantId: lead.tenantId || '',
                                  name: lead.name,
                                  phone: lead.phone,
                                  email: lead.email,
                                  tags: [],
                                  chatStatus: 'open',
                                  leadStage: lead.stage
                                });
                                onNavigateToChats();
                              }}
                              title="Open WhatsApp Chat"
                              className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/25 cursor-pointer"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            waUrl && (
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="WhatsApp Prospect"
                                className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                              </a>
                            )
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(lead)}
                            title="Edit Lead"
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-white/[0.1] text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => setDeleteTarget({ item: lead, anchorEl: e.currentTarget })}
                            title="Delete Lead"
                            className="p-1.5 rounded-lg border border-rose-200/80 dark:border-rose-500/25 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {LEAD_STAGES.filter((s) => stageFilter === 'all' || stageFilter === s).map((stage) => {
            const colLeads = filteredLeads.filter((l) => l.stage === stage);
            return (
              <div key={stage} className={`${RE_SURFACE} p-3 space-y-2.5`}>
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">{stage}</span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/[0.08] text-[10px] font-bold text-slate-600 dark:text-zinc-300">
                    {colLeads.length}
                  </span>
                </div>
                {colLeads.length === 0 ? (
                  <p className="text-[11px] text-center py-6 text-slate-400 dark:text-zinc-500 border border-dashed border-slate-200 dark:border-white/[0.08] rounded-xl">
                    Empty stage
                  </p>
                ) : (
                  colLeads.map((l) => (
                    <div key={l._id} className={`${RE_CARD} p-3 space-y-2`}>
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">{l.name}</span>
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                          {l.score}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                        {l.preferredType} · {formatCompactMoney(l.budgetMax, l.currency)}
                      </p>
                      <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-white/[0.06]">
                        <button
                          type="button"
                          onClick={() => openActivityModal(l)}
                          className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                        >
                          Activity / EOI
                        </button>
                        <button
                          type="button"
                          onClick={() => openConvertModal(l)}
                          className="text-[10px] font-bold text-slate-600 dark:text-zinc-300 hover:text-emerald-500 cursor-pointer"
                        >
                          Book →
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Lead Modal */}
      <ReModal
        open={leadModalOpen}
        onClose={() => setLeadModalOpen(false)}
        title={editingLead ? `Edit Prospect · ${editingLead.name}` : 'Capture Prospective Buyer Inquiry'}
        subtitle="RERA / Sell.do lead scoring & CP attribution"
        footer={
          <>
            <button type="button" onClick={() => setLeadModalOpen(false)} className={RE_BTN_SECONDARY}>
              Cancel
            </button>
            <button type="submit" form="lead-form" disabled={savingLead} className={RE_BTN_PRIMARY}>
              {savingLead ? 'Saving...' : editingLead ? 'Save Prospect' : 'Capture Lead'}
            </button>
          </>
        }
      >
        <form id="lead-form" onSubmit={handleSaveLead} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={RE_LABEL}>Full Name *</label>
              <input type="text" required value={formName} onChange={(e) => setFormName(e.target.value)} className={RE_INPUT} />
            </div>
            <div>
              <label className={RE_LABEL}>Phone Number *</label>
              <input type="text" required value={formPhone} onChange={(e) => setFormPhone(e.target.value)} className={RE_INPUT} />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={RE_LABEL}>Source</label>
              <select value={formSource} onChange={(e) => setFormSource(e.target.value as RealEstateLead['source'])} className={RE_INPUT}>
                {LEAD_SOURCES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={RE_LABEL}>Market</label>
              <select value={formCountry} onChange={(e) => setFormCountry(e.target.value as 'IN' | 'AE' | 'GLOBAL')} className={RE_INPUT}>
                <option value="IN">India (INR)</option>
                <option value="AE">Dubai / UAE (AED)</option>
                <option value="GLOBAL">NRI / Global</option>
              </select>
            </div>
            <div>
              <label className={RE_LABEL}>Unit Type</label>
              <select value={formType} onChange={(e) => setFormType(e.target.value as RealEstateLead['preferredType'])} className={RE_INPUT}>
                <option value="Apartment">Apartment</option>
                <option value="Penthouse">Penthouse</option>
                <option value="Villa">Villa</option>
                <option value="Commercial Office">Commercial Office</option>
                <option value="Retail Shop">Retail Shop</option>
                <option value="Plot">Plot</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={RE_LABEL}>Budget Min</label>
              <input type="number" min={0} value={formBudgetMin} onChange={(e) => setFormBudgetMin(Number(e.target.value))} className={RE_INPUT} />
            </div>
            <div>
              <label className={RE_LABEL}>Budget Max</label>
              <input type="number" min={0} value={formBudgetMax} onChange={(e) => setFormBudgetMax(Number(e.target.value))} className={RE_INPUT} />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={RE_LABEL}>Interested Project</label>
              <input type="text" value={formProject} onChange={(e) => setFormProject(e.target.value)} className={RE_INPUT} />
            </div>
            <div>
              <label className={RE_LABEL}>Tagged Channel Partner (Optional)</label>
              <input type="text" value={formCpName} onChange={(e) => setFormCpName(e.target.value)} className={RE_INPUT} />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={RE_LABEL}>Preferred Localities</label>
              <input type="text" value={formLocations} onChange={(e) => setFormLocations(e.target.value)} className={RE_INPUT} />
            </div>
            <div>
              <label className={RE_LABEL}>Assigned RM</label>
              <input type="text" value={formAgent} onChange={(e) => setFormAgent(e.target.value)} className={RE_INPUT} />
            </div>
          </div>

          <div>
            <label className={RE_LABEL}>Requirements / Notes</label>
            <textarea rows={2} value={formNotes} onChange={(e) => setFormNotes(e.target.value)} className={RE_INPUT} />
          </div>
        </form>
      </ReModal>

      {/* Activity Timeline & EOI Token Modal */}
      <ReModal
        open={Boolean(activityLead)}
        onClose={() => setActivityLead(null)}
        title={`Lead Timeline & EOI Desk · ${activityLead?.name}`}
        subtitle={`${activityLead?.phone} · Stage: ${activityLead?.stage}`}
        footer={
          activityLead && (
            <>
              {(activityLead.eoiAmount || 0) > 0 && (
                <button type="button" onClick={() => handlePrintEoiReceipt(activityLead)} className={RE_BTN_SECONDARY}>
                  <Printer className="w-3.5 h-3.5" /> Print EOI Receipt
                </button>
              )}
              <button type="button" onClick={() => setActivityLead(null)} className={RE_BTN_SECONDARY}>
                Close
              </button>
            </>
          )
        }
      >
        {activityLead && (
          <div className="space-y-4">
            <form onSubmit={handleLogActivity} className="space-y-3 p-3.5 rounded-xl bg-slate-50 dark:bg-[#16161b] border border-slate-200/70 dark:border-white/[0.06]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={RE_LABEL}>Interaction Type</label>
                  <select
                    value={activityType}
                    onChange={(e) => setActivityType(e.target.value as typeof activityType)}
                    className={RE_INPUT}
                  >
                    <option value="Call">Call Follow-up</option>
                    <option value="WhatsApp">WhatsApp Outreach</option>
                    <option value="Site Visit">Site Tour Update</option>
                    <option value="EOI Token">Collect EOI Token Cheque / UTR</option>
                    <option value="Note">Internal RM Note</option>
                  </select>
                </div>
                {activityType === 'EOI Token' && (
                  <div>
                    <label className={RE_LABEL}>EOI Deposit ({activityLead.currency})</label>
                    <input
                      type="number"
                      min={1000}
                      value={eoiAmount}
                      onChange={(e) => setEoiAmount(Number(e.target.value))}
                      className={RE_INPUT}
                    />
                  </div>
                )}
              </div>
              {activityType === 'EOI Token' && (
                <div>
                  <label className={RE_LABEL}>EOI Receipt / Cheque Ref #</label>
                  <input type="text" value={eoiReceipt} onChange={(e) => setEoiReceipt(e.target.value)} className={RE_INPUT} />
                </div>
              )}
              <div>
                <label className={RE_LABEL}>Summary / Remarks *</label>
                <textarea
                  rows={2}
                  required
                  value={activitySummary}
                  onChange={(e) => setActivitySummary(e.target.value)}
                  placeholder="e.g. Discussed Tower-A high floor 3BHK inventory; client ready to deposit ₹5L priority EOI."
                  className={RE_INPUT}
                />
              </div>
              <button type="submit" disabled={savingActivity} className={RE_BTN_PRIMARY}>
                <CheckCircle2 className="w-3.5 h-3.5" />
                {savingActivity ? 'Logging...' : activityType === 'EOI Token' ? 'Post EOI Token Receipt' : 'Log Interaction'}
              </button>
            </form>

            <div className="space-y-2">
              <h4 className="text-xs font-bold text-slate-700 dark:text-zinc-300">
                Chronological Log ({activityLead.activities?.length || 0})
              </h4>
              {(activityLead.activities || []).length === 0 ? (
                <p className="text-xs text-slate-400">No interactions logged yet.</p>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {[...(activityLead.activities || [])].reverse().map((act, idx) => (
                    <div key={idx} className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#111216] border border-slate-200/70 dark:border-white/[0.06] text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-emerald-600 dark:text-emerald-400">{act.type}</span>
                        <span className="text-[10px] text-slate-400">
                          {act.actor} · {new Date(act.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-slate-700 dark:text-zinc-200 mt-1">{act.summary}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </ReModal>

      {/* Schedule Visit Quick Modal */}
      <ReModal
        open={Boolean(visitLead)}
        onClose={() => setVisitLead(null)}
        title={`Schedule Chauffeur Visit · ${visitLead?.name}`}
        maxWidthClass="max-w-md"
        footer={
          <>
            <button type="button" onClick={() => setVisitLead(null)} className={RE_BTN_SECONDARY}>Cancel</button>
            <button type="submit" form="quick-visit-form" disabled={savingVisit} className={RE_BTN_PRIMARY}>
              {savingVisit ? 'Booking...' : 'Book Chauffeur Tour'}
            </button>
          </>
        }
      >
        <form id="quick-visit-form" onSubmit={handleScheduleVisit} className="space-y-3">
          <div>
            <label className={RE_LABEL}>Experience Centre / Project</label>
            <input type="text" required value={visitProperty} onChange={(e) => setVisitProperty(e.target.value)} className={RE_INPUT} />
          </div>
          <div>
            <label className={RE_LABEL}>Date &amp; Time</label>
            <input type="datetime-local" value={visitDateTime} onChange={(e) => setVisitDateTime(e.target.value)} className={RE_INPUT} />
          </div>
          <div>
            <label className={RE_LABEL}>Chauffeur Dispatch</label>
            <input type="text" value={visitDriver} onChange={(e) => setVisitDriver(e.target.value)} className={RE_INPUT} />
          </div>
        </form>
      </ReModal>

      {/* Convert to Deal Modal */}
      <ReModal
        open={Boolean(convertLead)}
        onClose={() => setConvertLead(null)}
        title={`Convert to Booking Deal · ${convertLead?.name}`}
        maxWidthClass="max-w-lg"
        footer={
          <>
            <button type="button" onClick={() => setConvertLead(null)} className={RE_BTN_SECONDARY}>Cancel</button>
            <button type="submit" form="convert-deal-form" disabled={converting} className={RE_BTN_PRIMARY}>
              {converting ? 'Booking...' : 'Confirm Booking Deal'}
            </button>
          </>
        }
      >
        <form id="convert-deal-form" onSubmit={handleConvertToDeal} className="space-y-3">
          <div>
            <label className={RE_LABEL}>Select Available Inventory Unit (Optional)</label>
            <select
              value={convertUnitId}
              onChange={(e) => {
                const u = units.find((item) => item._id === e.target.value);
                setConvertUnitId(e.target.value);
                if (u) {
                  setConvertTitle(`${u.projectName} · Unit ${u.unitNumber} (${u.unitType})`);
                  setConvertValue(u.totalAgreementValue);
                }
              }}
              className={RE_INPUT}
            >
              <option value="">-- Custom / Unlisted Unit --</option>
              {units
                .filter((u) => u.status === 'Available' || u.status === 'Held')
                .map((u) => (
                  <option key={u._id} value={u._id}>
                    {u.projectName} · {u.unitNumber} ({u.unitType} · {formatCompactMoney(u.totalAgreementValue, u.currency)})
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className={RE_LABEL}>Booking Unit Title</label>
            <input type="text" required value={convertTitle} onChange={(e) => setConvertTitle(e.target.value)} className={RE_INPUT} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={RE_LABEL}>Agreement Value</label>
              <input type="number" min={1000} value={convertValue} onChange={(e) => setConvertValue(Number(e.target.value))} className={RE_INPUT} />
            </div>
            <div>
              <label className={RE_LABEL}>Booking Token Paid</label>
              <input type="number" min={0} value={convertPaid} onChange={(e) => setConvertPaid(Number(e.target.value))} className={RE_INPUT} />
            </div>
          </div>
        </form>
      </ReModal>

      <ReConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Buyer Lead"
        description={`Permanently delete "${deleteTarget?.item.name}" (${deleteTarget?.item.phone})?`}
        confirmLabel="Delete Lead"
        destructive
        loading={deleting}
        anchorEl={deleteTarget?.anchorEl ?? null}
        onConfirm={handleDeleteLead}
        onCancel={() => setDeleteTarget(null)}
      />

      <ReToastBanner toast={toast} onClose={clearToast} />
    </div>
  );
};
