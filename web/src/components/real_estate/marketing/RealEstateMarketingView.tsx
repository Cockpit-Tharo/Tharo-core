'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiClient } from '@/lib/api';
import { RealEstateCampaign, RealEstateProject } from '@/types/realEstate';
import {
  Copy,
  Download,
  Edit3,
  Globe,
  Megaphone,
  PauseCircle,
  PlayCircle,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2
} from 'lucide-react';
import {
  RE_BTN_PRIMARY,
  RE_BTN_SECONDARY,
  RE_CARD,
  RE_INPUT,
  RE_LABEL,
  RE_SURFACE,
  ReConfirmDialog,
  ReEmptyState,
  ReModal,
  ReToastBanner,
  useReToast
} from '../shared/RealEstatePrimitives';
import {
  exportSafeCsv,
  extractErrorMessage,
  formatCompactMoney
} from '../shared/realEstateUtils';

export function RealEstateMarketingView() {
  const { toast, showToast, clearToast } = useReToast();
  const [campaigns, setCampaigns] = useState<RealEstateCampaign[]>([]);
  const [projects, setProjects] = useState<RealEstateProject[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RealEstateCampaign | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    channel: 'Meta Ads (Instagram / FB)' as RealEstateCampaign['channel'],
    linkedProject: 'Skyline Elysium Towers',
    country: 'IN' as 'IN' | 'AE',
    budget: 800000,
    spent: 0,
    leadsCount: 0,
    siteVisitsCount: 0,
    bookingsCount: 0,
    status: 'Active' as RealEstateCampaign['status'],
    reraDisclaimerText: 'MahaRERA Reg: P51900051284 | https://maharera.mahaonline.gov.in',
    trakheesiPermit: '',
    adCopyHeadline: '',
    utmSource: ''
  });

  const [deleteTarget, setDeleteTarget] = useState<{
    item: RealEstateCampaign;
    anchorEl: HTMLElement | null;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchData = useCallback(async (showSpinner = true) => {
    try {
      if (showSpinner) setLoading(true);
      const [campRes, prjRes] = await Promise.all([
        apiClient<{ success: boolean; campaigns: RealEstateCampaign[] }>('/api/real-estate/campaigns'),
        apiClient<{ success: boolean; projects: RealEstateProject[] }>('/api/real-estate/projects').catch(() => ({
          success: true,
          projects: [] as RealEstateProject[]
        }))
      ]);
      if (campRes?.campaigns) setCampaigns(campRes.campaigns);
      if (prjRes?.projects) setProjects(prjRes.projects);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load marketing campaigns.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void Promise.resolve().then(() => fetchData(false));
  }, [fetchData]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return campaigns.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (q) {
        const hay = `${c.name} ${c.channel} ${c.linkedProject} ${c.trakheesiPermit || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [campaigns, statusFilter, searchQuery]);

  const funnelTotals = useMemo(() => {
    const totalSpent = campaigns.reduce((acc, c) => acc + (c.spent || 0), 0);
    const totalLeads = campaigns.reduce((acc, c) => acc + (c.leadsCount || 0), 0);
    const totalVisits = campaigns.reduce((acc, c) => acc + (c.siteVisitsCount || 0), 0);
    const totalBookings = campaigns.reduce((acc, c) => acc + (c.bookingsCount || 0), 0);
    const avgCpl = totalLeads > 0 ? Math.round(totalSpent / totalLeads) : 0;
    return { totalSpent, totalLeads, totalVisits, totalBookings, avgCpl };
  }, [campaigns]);

  const openCreate = () => {
    const prj = projects[0];
    setEditing(null);
    setForm({
      name: '',
      channel: 'Meta Ads (Instagram / FB)',
      linkedProject: prj?.name || 'Skyline Elysium Towers',
      country: prj?.country === 'AE' ? 'AE' : 'IN',
      budget: 750000,
      spent: 0,
      leadsCount: 0,
      siteVisitsCount: 0,
      bookingsCount: 0,
      status: 'Active',
      reraDisclaimerText: prj?.reraNumber
        ? `RERA Reg: ${prj.reraNumber} | Verified Developer Listing`
        : 'MahaRERA Reg: P51900051284',
      trakheesiPermit: '',
      adCopyHeadline: `Reserve Your Exclusive Residence at ${prj?.name || 'Skyline Elysium Towers'}`,
      utmSource: 'meta_nri_launch'
    });
    setModalOpen(true);
  };

  const openEdit = (c: RealEstateCampaign) => {
    setEditing(c);
    setForm({
      name: c.name,
      channel: c.channel,
      linkedProject: c.linkedProject,
      country: c.country,
      budget: c.budget,
      spent: c.spent,
      leadsCount: c.leadsCount,
      siteVisitsCount: c.siteVisitsCount,
      bookingsCount: c.bookingsCount,
      status: c.status,
      reraDisclaimerText: c.reraDisclaimerText || '',
      trakheesiPermit: c.trakheesiPermit || '',
      adCopyHeadline: c.adCopyHeadline || '',
      utmSource: c.utmSource || ''
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.linkedProject.trim()) {
      showToast('Campaign name and project are required.', 'error');
      return;
    }
    try {
      setSaving(true);
      const payload = { ...form, currency: form.country === 'AE' ? 'AED' : 'INR' };
      if (editing) {
        const res = await apiClient<{ success: boolean; campaign: RealEstateCampaign }>(
          `/api/real-estate/campaigns/${editing._id}`,
          { method: 'PUT', body: JSON.stringify(payload) }
        );
        if (res?.campaign) setCampaigns((prev) => prev.map((c) => (c._id === editing._id ? res.campaign : c)));
        showToast(`Updated campaign "${form.name}".`);
      } else {
        const res = await apiClient<{ success: boolean; campaign: RealEstateCampaign }>(
          '/api/real-estate/campaigns',
          { method: 'POST', body: JSON.stringify(payload) }
        );
        if (res?.campaign) setCampaigns((prev) => [res.campaign, ...prev]);
        showToast(`Launched campaign "${form.name}".`);
      }
      setModalOpen(false);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to save campaign.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (c: RealEstateCampaign) => {
    const nextStatus = c.status === 'Active' ? 'Paused' : 'Active';
    try {
      const res = await apiClient<{ success: boolean; campaign: RealEstateCampaign }>(
        `/api/real-estate/campaigns/${c._id}`,
        { method: 'PUT', body: JSON.stringify({ status: nextStatus }) }
      );
      if (res?.campaign) setCampaigns((prev) => prev.map((item) => (item._id === c._id ? res.campaign : item)));
      showToast(`Campaign "${c.name}" ${nextStatus.toLowerCase()}.`);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to change campaign status.'), 'error');
    }
  };

  const handleCopyAdKit = async (c: RealEstateCampaign) => {
    const copyBlock = `${c.adCopyHeadline || c.name}\nProject: ${c.linkedProject}\n${
      c.trakheesiPermit ? `Trakheesi Permit: ${c.trakheesiPermit}\n` : ''
    }${c.reraDisclaimerText || ''}`;
    try {
      await navigator.clipboard.writeText(copyBlock);
      showToast('Copied compliant RERA/Trakheesi ad copy to clipboard.');
    } catch {
      showToast('Clipboard permission unavailable in browser.', 'info');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget.item;
    try {
      setDeleting(true);
      await apiClient(`/api/real-estate/campaigns/${target._id}`, { method: 'DELETE' });
      setCampaigns((prev) => prev.filter((c) => c._id !== target._id));
      setDeleteTarget(null);
      showToast('Campaign removed.');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to remove campaign.'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleExport = () => {
    exportSafeCsv(
      'developer-marketing-roi',
      ['Campaign', 'Channel', 'Project', 'Country', 'Budget', 'Spent', 'Leads', 'Site Visits', 'Bookings', 'CPL', 'RERA / Trakheesi'],
      filtered.map((c) => [
        c.name,
        c.channel,
        c.linkedProject,
        c.country,
        c.budget,
        c.spent,
        c.leadsCount,
        c.siteVisitsCount,
        c.bookingsCount,
        c.leadsCount > 0 ? Math.round(c.spent / c.leadsCount) : 0,
        c.trakheesiPermit || c.reraDisclaimerText || ''
      ])
    );
    showToast('Exported safe campaign ROI CSV.');
  };

  return (
    <div className="p-4 sm:p-6 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
            <Megaphone className="w-6 h-6 text-emerald-500 shrink-0" />
            Portal Syndication, Paid Acquisition &amp; RERA Ad Compliance
          </h1>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
            PropertyFinder / 99acres / Meta / Google UTM Attribution · Live CPL-to-Booking Funnel · Trakheesi Permit Lock
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={handleExport} className={RE_BTN_SECONDARY}>
            <Download className="w-3.5 h-3.5" /> Export ROI CSV
          </button>
          <button type="button" onClick={openCreate} className={RE_BTN_PRIMARY}>
            <Plus className="w-3.5 h-3.5" /> Launch Campaign
          </button>
        </div>
      </div>

      {/* Funnel KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className={`${RE_CARD} p-4`}>
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">Ad Spend to Date</p>
          <p className="text-xl font-extrabold text-slate-900 dark:text-white mt-1.5">
            {formatCompactMoney(funnelTotals.totalSpent, 'INR')}
          </p>
        </div>
        <div className={`${RE_CARD} p-4`}>
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">Qualified Inquiries</p>
          <p className="text-xl font-extrabold text-slate-900 dark:text-white mt-1.5">
            {funnelTotals.totalLeads.toLocaleString()}
          </p>
        </div>
        <div className={`${RE_CARD} p-4`}>
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">Site Visits Driven</p>
          <p className="text-xl font-extrabold text-sky-600 dark:text-sky-400 mt-1.5">{funnelTotals.totalVisits}</p>
        </div>
        <div className={`${RE_CARD} p-4`}>
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">Bookings Closed</p>
          <p className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1.5">
            {funnelTotals.totalBookings} Units
          </p>
        </div>
        <div className={`${RE_CARD} p-4 col-span-2 lg:col-span-1`}>
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">Blended CPL</p>
          <p className="text-xl font-extrabold text-slate-900 dark:text-white mt-1.5">
            ₹{funnelTotals.avgCpl.toLocaleString('en-IN')}
          </p>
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
            placeholder="Search campaign name, project, portal or Trakheesi permit..."
            className={`${RE_INPUT} pl-9`}
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className={`${RE_INPUT} sm:w-44`}
        >
          <option value="all">All Statuses</option>
          <option value="Active">Active</option>
          <option value="Paused">Paused</option>
          <option value="Draft">Draft</option>
          <option value="Completed">Completed</option>
        </select>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2].map((n) => (
            <div key={n} className={`${RE_CARD} h-52 animate-pulse`} />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <ReEmptyState
          icon={<Globe className="w-5 h-5" />}
          title="No campaigns match filters"
          description="Track Meta, Google, PropertyFinder, Bayut, and 99acres ROI with statutory RERA & Trakheesi compliance."
          action={
            <button type="button" onClick={openCreate} className={RE_BTN_PRIMARY}>
              <Plus className="w-3.5 h-3.5" /> Launch First Campaign
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((c) => {
            const cpl = c.leadsCount > 0 ? Math.round(c.spent / c.leadsCount) : 0;
            const utilization = c.budget > 0 ? Math.min(100, Math.round((c.spent / c.budget) * 100)) : 0;
            return (
              <div key={c._id} className={`${RE_CARD} p-5 flex flex-col justify-between gap-4`}>
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/[0.06] text-[10px] font-bold text-slate-700 dark:text-zinc-200">
                          {c.channel}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-[10px] font-bold">
                          {c.linkedProject}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white mt-2">{c.name}</h3>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleStatus(c)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold border shrink-0 cursor-pointer ${
                        c.status === 'Active'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                          : 'bg-slate-500/15 text-slate-600 dark:text-zinc-400 border-slate-500/25'
                      }`}
                    >
                      {c.status === 'Active' ? (
                        <PlayCircle className="w-3 h-3" />
                      ) : (
                        <PauseCircle className="w-3 h-3" />
                      )}
                      {c.status}
                    </button>
                  </div>

                  {/* Funnel Metrics */}
                  <div className="grid grid-cols-4 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-[#111216] border border-slate-200/60 dark:border-white/[0.06] text-center">
                    <div>
                      <p className="text-[10px] text-slate-500 dark:text-zinc-400">Leads</p>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{c.leadsCount}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500 dark:text-zinc-400">Visits</p>
                      <p className="text-sm font-bold text-sky-600 dark:text-sky-400">{c.siteVisitsCount}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500 dark:text-zinc-400">Bookings</p>
                      <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400">{c.bookingsCount}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500 dark:text-zinc-400">CPL</p>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {c.currency === 'AED' ? `AED ${cpl}` : `₹${cpl}`}
                      </p>
                    </div>
                  </div>

                  {/* Spend Utilization */}
                  <div>
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="text-slate-500 dark:text-zinc-400">
                        Spent {formatCompactMoney(c.spent, c.currency)} of {formatCompactMoney(c.budget, c.currency)}
                      </span>
                      <span className="font-bold text-slate-700 dark:text-zinc-200">{utilization}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 dark:bg-white/[0.06] overflow-hidden">
                      <div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: `${utilization}%` }} />
                    </div>
                  </div>

                  {/* RERA / Trakheesi Notice */}
                  {(c.reraDisclaimerText || c.trakheesiPermit) && (
                    <div className="p-2.5 rounded-xl bg-emerald-500/[0.06] border border-emerald-500/20 text-[11px] text-slate-600 dark:text-zinc-300 flex items-start gap-2">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1">
                        {c.adCopyHeadline && (
                          <p className="font-semibold text-slate-800 dark:text-zinc-100 truncate flex items-center gap-1">
                            <Sparkles className="w-3 h-3 text-emerald-500 shrink-0" /> {c.adCopyHeadline}
                          </p>
                        )}
                        <p className="text-[10px] text-slate-500 dark:text-zinc-400 mt-0.5">
                          {c.trakheesiPermit ? `Trakheesi Permit: ${c.trakheesiPermit} · ` : ''}
                          {c.reraDisclaimerText}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-2.5 border-t border-slate-100 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopyAdKit(c)}
                    className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy Compliant Ad Copy
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button type="button" onClick={() => openEdit(c)} className={RE_BTN_SECONDARY}>
                      <Edit3 className="w-3 h-3" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={(e) => setDeleteTarget({ item: c, anchorEl: e.currentTarget })}
                      className="p-2 rounded-xl border border-rose-200/80 dark:border-rose-500/25 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                      aria-label={`Delete ${c.name}`}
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

      {/* Campaign Modal */}
      <ReModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Launch Real Estate Marketing Campaign'}
        subtitle="Attribution tracking with RERA / DLD Trakheesi compliance tags"
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className={RE_BTN_SECONDARY}>
              Cancel
            </button>
            <button type="submit" form="campaign-form" disabled={saving} className={RE_BTN_PRIMARY}>
              {saving ? 'Saving...' : editing ? 'Save Campaign' : 'Publish Campaign'}
            </button>
          </>
        }
      >
        <form id="campaign-form" onSubmit={handleSave} className="space-y-3">
          <div>
            <label className={RE_LABEL}>Campaign Title</label>
            <input
              type="text"
              placeholder="e.g. Skyline Tower-A Monsoon Luxury Launch"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className={RE_INPUT}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={RE_LABEL}>Acquisition Channel</label>
              <select
                value={form.channel}
                onChange={(e) => setForm({ ...form, channel: e.target.value as RealEstateCampaign['channel'] })}
                className={RE_INPUT}
              >
                <option value="Meta Ads (Instagram / FB)">Meta Ads (Instagram / FB)</option>
                <option value="Google Search & YouTube">Google Search &amp; YouTube</option>
                <option value="PropertyFinder & Bayut">PropertyFinder &amp; Bayut</option>
                <option value="99acres & MagicBricks">99acres &amp; MagicBricks</option>
                <option value="CP Roadshow & Events">CP Roadshow &amp; Events</option>
                <option value="Print & Hoarding">Print &amp; Hoarding</option>
              </select>
            </div>
            <div>
              <label className={RE_LABEL}>Linked Project</label>
              <input
                type="text"
                value={form.linkedProject}
                onChange={(e) => setForm({ ...form, linkedProject: e.target.value })}
                className={RE_INPUT}
                required
              />
            </div>
            <div>
              <label className={RE_LABEL}>Market</label>
              <select
                value={form.country}
                onChange={(e) => setForm({ ...form, country: e.target.value as 'IN' | 'AE' })}
                className={RE_INPUT}
              >
                <option value="IN">India (INR · RERA)</option>
                <option value="AE">Dubai (AED · Trakheesi)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div>
              <label className={RE_LABEL}>Budget</label>
              <input
                type="number"
                min={0}
                value={form.budget}
                onChange={(e) => setForm({ ...form, budget: Number(e.target.value) })}
                className={RE_INPUT}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Spent</label>
              <input
                type="number"
                min={0}
                value={form.spent}
                onChange={(e) => setForm({ ...form, spent: Number(e.target.value) })}
                className={RE_INPUT}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Leads</label>
              <input
                type="number"
                min={0}
                value={form.leadsCount}
                onChange={(e) => setForm({ ...form, leadsCount: Number(e.target.value) })}
                className={RE_INPUT}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Visits</label>
              <input
                type="number"
                min={0}
                value={form.siteVisitsCount}
                onChange={(e) => setForm({ ...form, siteVisitsCount: Number(e.target.value) })}
                className={RE_INPUT}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Bookings</label>
              <input
                type="number"
                min={0}
                value={form.bookingsCount}
                onChange={(e) => setForm({ ...form, bookingsCount: Number(e.target.value) })}
                className={RE_INPUT}
              />
            </div>
          </div>

          <div>
            <label className={RE_LABEL}>Primary Ad Copy Headline</label>
            <input
              type="text"
              value={form.adCopyHeadline}
              onChange={(e) => setForm({ ...form, adCopyHeadline: e.target.value })}
              className={RE_INPUT}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={RE_LABEL}>MahaRERA / Statutory Disclaimer</label>
              <input
                type="text"
                value={form.reraDisclaimerText}
                onChange={(e) => setForm({ ...form, reraDisclaimerText: e.target.value })}
                className={RE_INPUT}
              />
            </div>
            <div>
              <label className={RE_LABEL}>Dubai Trakheesi Permit # (if UAE)</label>
              <input
                type="text"
                placeholder="e.g. 7149284110"
                value={form.trakheesiPermit}
                onChange={(e) => setForm({ ...form, trakheesiPermit: e.target.value })}
                className={RE_INPUT}
              />
            </div>
          </div>
        </form>
      </ReModal>

      <ReConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Campaign"
        description={`Delete "${deleteTarget?.item.name}"? Attribution history for existing leads remains intact.`}
        confirmLabel="Delete"
        destructive
        loading={deleting}
        anchorEl={deleteTarget?.anchorEl ?? null}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <ReToastBanner toast={toast} onClose={clearToast} />
    </div>
  );
}
