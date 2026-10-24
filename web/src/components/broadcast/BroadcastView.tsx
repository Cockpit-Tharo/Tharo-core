'use client';

import React, { useState, useEffect } from 'react';
import { Tenant, MetaTemplate } from '@/types';
import { apiClient } from '@/lib/api';
import {
  Megaphone,
  Plus,
  RotateCw,
  Search,
  CheckCircle2,
  Clock,
  AlertCircle,
  Users,
  Send,
  X,
  Sparkles,
  BarChart2,
  Wallet,
  Calendar
} from 'lucide-react';

interface BroadcastViewProps {
  tenant: Tenant | null;
  onRefreshWallet: () => void;
  initialSegmentRules?: any;
}

export const BroadcastView: React.FC<BroadcastViewProps> = ({
  tenant,
  onRefreshWallet,
  initialSegmentRules,
}) => {
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [templates, setTemplates] = useState<MetaTemplate[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isWizardOpen, setIsWizardOpen] = useState(false);

  // Wizard form state
  const [campaignName, setCampaignName] = useState('');
  const [selectedTemplateName, setSelectedTemplateName] = useState('');
  const [templateParams, setTemplateParams] = useState<string[]>([]);
  const [scheduleType, setScheduleType] = useState<'immediate' | 'later'>('immediate');
  const [scheduledMinutesFromNow, setScheduledMinutesFromNow] = useState(15);
  const [audiencePreview, setAudiencePreview] = useState<{
    count: number;
    estimatedCostFormatted?: string;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [wizardError, setWizardError] = useState<string | null>(null);

  // Dynamic KPI calculations (no hardcoded metrics)
  const totalRecipients = campaigns.reduce((acc, c) => acc + (c.totalRecipients || 0), 0);
  const totalDelivered = campaigns.reduce((acc, c) => acc + (c.deliveredCount || 0), 0);
  const deliverySuccessRate = totalRecipients > 0
    ? `${((totalDelivered / totalRecipients) * 100).toFixed(1)}%`
    : '—';

  const fetchCampaigns = async () => {
    if (!tenant) return;
    setIsLoading(true);
    try {
      const res = await apiClient(`/api/campaigns?tenantId=${tenant.id}`);
      setCampaigns(res.campaigns || []);
    } catch (err) {
      console.error('Failed to load campaigns:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchTemplates = async () => {
    if (!tenant) return;
    try {
      const res = await apiClient(`/api/tenants/${tenant.slug}/templates?status=APPROVED`);
      const approved = res.templates || [];
      setTemplates(approved);
      if (approved.length > 0 && !selectedTemplateName) {
        setSelectedTemplateName(approved[0].name);
      }
    } catch (err) {
      console.error('Failed to load templates for broadcast:', err);
    }
  };

  useEffect(() => {
    fetchCampaigns();
    fetchTemplates();
  }, [tenant]);

  // If initial segment rules passed, automatically open wizard
  useEffect(() => {
    if (initialSegmentRules) {
      setCampaignName(`Campaign: ${new Date().toLocaleDateString('en-IN')}`);
      setIsWizardOpen(true);
    }
  }, [initialSegmentRules]);

  const selectedTemplate = templates.find((t) => t.name === selectedTemplateName);

  // Preview audience
  const handlePreviewAudience = async () => {
    if (!tenant || !selectedTemplateName) return;
    try {
      const res = await apiClient('/api/campaigns/preview-audience', {
        method: 'POST',
        body: JSON.stringify({
          tenantId: tenant.id,
          templateName: selectedTemplateName,
          segmentFilters: {
            tags: initialSegmentRules?.tags || [],
            leadStages: initialSegmentRules?.stages || [],
            excludeOptedOut: true,
          },
        }),
      });

      setAudiencePreview({
        count: res.matchingAudienceCount || 0,
        estimatedCostFormatted: res.estimatedCostFormatted,
      });
    } catch (err) {
      console.warn('Audience preview error:', err);
    }
  };

  useEffect(() => {
    if (isWizardOpen && selectedTemplateName) {
      handlePreviewAudience();
    }
  }, [isWizardOpen, selectedTemplateName]);

  const handleLaunchCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant || !selectedTemplateName) return;

    setIsSubmitting(true);
    setWizardError(null);

    try {
      const minutes = scheduleType === 'immediate' ? 1 : Math.max(1, scheduledMinutesFromNow);
      const futureDate = new Date(Date.now() + minutes * 60 * 1000);

      await apiClient('/api/campaigns', {
        method: 'POST',
        body: JSON.stringify({
          tenantId: tenant.id,
          name: campaignName.trim(),
          templateName: selectedTemplateName,
          templateLanguage: selectedTemplate?.language || 'en',
          templateParams,
          segmentFilters: {
            tags: initialSegmentRules?.tags || [],
            leadStages: initialSegmentRules?.stages || [],
            excludeOptedOut: true,
          },
          scheduledAt: futureDate.toISOString(),
          timezone: 'Asia/Kolkata',
        }),
      });

      setIsWizardOpen(false);
      onRefreshWallet();
      await fetchCampaigns();
    } catch (err: any) {
      const msg = err.error ? (typeof err.error === 'string' ? err.error : JSON.stringify(err.error)) : err.message;
      setWizardError(msg || 'Failed to schedule campaign.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-transparent select-none overflow-hidden font-sans">
      {/* ── 1. SUB-HEADER: MONOCHROME PILL & SEGMENTED HIERARCHY ── */}
      <div className="px-5 md:px-8 pt-5 pb-3 shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/60 dark:border-slate-800/80">
        {/* Category Filters in Matte-Black Pill Segmented Controller */}
        <div className="flex items-center gap-1 overflow-x-auto scrollbar-none p-1.5 rounded-[22px] bg-slate-100/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 w-fit">
          {[
            { id: 'all', label: 'All Campaigns' },
            { id: 'active', label: 'Delivered & Live' },
            { id: 'scheduled', label: 'Scheduled Ahead' }
          ].map((tab) => (
            <button
              key={tab.id}
              className={`px-5 py-2 text-xs sm:text-[13px] font-semibold rounded-[16px] transition-all duration-200 cursor-pointer whitespace-nowrap ${
                tab.id === 'all'
                  ? 'bg-[#111b21] dark:bg-white text-white dark:text-[#111b21] shadow-xs font-bold scale-[1.01]'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-white/80 dark:hover:bg-slate-700/60'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tactile System Status & Actions */}
        <div className="flex items-center gap-2 flex-wrap text-xs">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs text-[11px] font-semibold text-slate-700 dark:text-slate-300">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span>{campaigns.length} Batches Dispatched</span>
          </div>

          <button
            onClick={fetchCampaigns}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/50 transition cursor-pointer"
            title="Refresh Campaigns"
          >
            <RotateCw className="w-3.5 h-3.5 text-slate-500" />
            <span>Refresh</span>
          </button>

          <button
            onClick={() => {
              setCampaignName(`Campaign: ${new Date().toLocaleDateString('en-IN')}`);
              setIsWizardOpen(true);
            }}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#111b21] hover:bg-black text-white dark:bg-white dark:text-[#111b21] dark:hover:bg-slate-100 shadow-xs transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Campaign</span>
          </button>
        </div>
      </div>

      {/* ── 2. MAIN BENTO WORKSPACE BODY ── */}
      <div className="flex-1 p-5 md:p-8 overflow-y-auto space-y-6">
        {/* Bento KPI Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
          <div className="p-6 bg-white dark:bg-slate-800/90 rounded-[24px] border border-slate-200/80 dark:border-slate-700/80 shadow-bento hover:shadow-bento-lg transition-all duration-200 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-4">
              <span className="text-[11px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider">
                Total Campaigns
              </span>
              <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center border border-indigo-100 dark:border-indigo-800/40">
                <Megaphone className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-3xl font-extrabold text-slate-900 dark:text-white font-mono tracking-tight">
                {campaigns.length}
              </div>
              <div className="text-xs text-slate-400 mt-1">Automated batch dispatches</div>
            </div>
          </div>

          <div className="p-6 bg-white dark:bg-slate-800/90 rounded-[24px] border border-slate-200/80 dark:border-slate-700/80 shadow-bento hover:shadow-bento-lg transition-all duration-200 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-4">
              <span className="text-[11px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider">
                Total Recipients
              </span>
              <div className="w-10 h-10 rounded-2xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center border border-blue-100 dark:border-blue-800/40">
                <Users className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-3xl font-extrabold text-slate-900 dark:text-white font-mono tracking-tight">
                {campaigns.reduce((acc, c) => acc + (c.totalRecipients || 0), 0).toLocaleString()}
              </div>
              <div className="text-xs text-slate-400 mt-1">Verified WhatsApp audience</div>
            </div>
          </div>

          <div className="p-6 bg-white dark:bg-slate-800/90 rounded-[24px] border border-slate-200/80 dark:border-slate-700/80 shadow-bento hover:shadow-bento-lg transition-all duration-200 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-4">
              <span className="text-[11px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider">
                Delivery Success
              </span>
              <div className="w-10 h-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center border border-emerald-100 dark:border-emerald-800/40">
                <CheckCircle2 className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 font-mono tracking-tight">
                {deliverySuccessRate}
              </div>
              <div className="text-xs text-slate-400 mt-1">
                {totalRecipients > 0 ? `${totalDelivered} of ${totalRecipients} delivered` : 'No dispatches yet'}
              </div>
            </div>
          </div>

          <div className="p-6 bg-white dark:bg-slate-800/90 rounded-[24px] border border-slate-200/80 dark:border-slate-700/80 shadow-bento hover:shadow-bento-lg transition-all duration-200 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-4">
              <span className="text-[11px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider">
                Wallet Balance
              </span>
              <div className="w-10 h-10 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center border border-amber-100 dark:border-amber-800/40">
                <Wallet className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-3xl font-extrabold text-slate-900 dark:text-white font-mono tracking-tight">
                ₹{tenant?.walletBalance.toFixed(2) || '0.00'}
              </div>
              <div className="text-xs text-slate-400 mt-1">Prepaid Meta credits available</div>
            </div>
          </div>
        </div>

        {/* Campaign History Table */}
        <div className="bg-white dark:bg-slate-800/90 rounded-[24px] border border-slate-200/80 dark:border-slate-700/80 shadow-bento overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-700/80 bg-slate-50/50 dark:bg-slate-900/40 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
              Campaign History & Dispatch Logs
            </span>
            <span className="text-xs text-slate-400 font-medium">
              Real-time delivery status
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/80 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-700/80 font-bold uppercase text-[11px] tracking-wider">
                  <th className="py-3 px-5">Campaign Name</th>
                  <th className="py-3 px-5">Template</th>
                  <th className="py-3 px-5">Status</th>
                  <th className="py-3 px-5">Audience</th>
                  <th className="py-3 px-5">Delivered</th>
                  <th className="py-3 px-5">Estimated Spend</th>
                  <th className="py-3 px-5">Scheduled For</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                {isLoading ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      Loading campaigns...
                    </td>
                  </tr>
                ) : campaigns.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-16 text-center text-slate-400">
                      <Megaphone className="w-10 h-10 mx-auto mb-2.5 opacity-30 text-slate-400" />
                      <div className="font-bold text-sm text-slate-700 dark:text-slate-300">No broadcast campaigns yet</div>
                      <div className="text-xs text-slate-400 mt-1">Click "New Campaign" to schedule your first batch dispatch.</div>
                    </td>
                  </tr>
                ) : (
                  campaigns.map((camp) => (
                    <tr key={camp._id} className="hover:bg-slate-50/60 dark:hover:bg-slate-700/30 transition">
                      <td className="py-3.5 px-5 font-bold text-slate-900 dark:text-white">{camp.name}</td>
                      <td className="py-3.5 px-5 font-mono text-xs text-slate-500 dark:text-slate-400">
                        {camp.templateName}
                      </td>
                      <td className="py-3.5 px-5">
                        <span
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 w-fit ${
                            camp.status === 'COMPLETED'
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60'
                              : camp.status === 'RUNNING'
                              ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200/60'
                              : camp.status === 'SCHEDULED'
                              ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200/60'
                              : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${
                            camp.status === 'COMPLETED' ? 'bg-emerald-500' : camp.status === 'RUNNING' ? 'bg-blue-500' : 'bg-amber-500'
                          }`} />
                          <span>{camp.status}</span>
                        </span>
                      </td>
                      <td className="py-3.5 px-5 font-mono text-slate-700 dark:text-slate-300">{camp.totalRecipients || 0}</td>
                      <td className="py-3.5 px-5 font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                        {camp.deliveredCount || 0}
                      </td>
                      <td className="py-3.5 px-5 font-mono font-medium text-slate-900 dark:text-white">
                        ₹{(camp.estimatedCost || 0).toFixed(2)}
                      </td>
                      <td className="py-3.5 px-5 text-slate-400 text-xs">
                        {camp.scheduledAt
                          ? new Date(camp.scheduledAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
                          : 'Immediate'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* New Campaign Launch Wizard Modal */}
      {isWizardOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 dark:bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 rounded-[28px] shadow-2xl max-w-lg w-full flex flex-col max-h-[90vh] overflow-hidden border border-slate-200/80 dark:border-slate-800 animate-in zoom-in-95 duration-150">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/40">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <Megaphone className="w-4 h-4" />
                </div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Launch Broadcast Campaign
                </h2>
              </div>
              <button
                onClick={() => setIsWizardOpen(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleLaunchCampaign} className="p-6 space-y-4 overflow-y-auto flex-1">
              {wizardError && (
                <div className="p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 rounded-xl text-xs text-rose-700 dark:text-rose-200 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{wizardError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                  Campaign Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Festival Dental Checkup Promo"
                  value={campaignName}
                  onChange={(e) => setCampaignName(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white outline-none focus:border-slate-400 transition"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                  Approved Meta WhatsApp Template
                </label>
                <select
                  value={selectedTemplateName}
                  onChange={(e) => setSelectedTemplateName(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white outline-none focus:border-slate-400 transition"
                  required
                >
                  {templates.map((tpl) => (
                    <option key={tpl._id} value={tpl.name}>
                      {tpl.displayName || tpl.name} ({tpl.category})
                    </option>
                  ))}
                </select>
              </div>

              {/* Audience Preview Box */}
              <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200/80 dark:border-slate-700 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400 font-medium">Target Audience:</span>
                  <span className="font-bold text-slate-900 dark:text-white font-mono">
                    {audiencePreview ? `${audiencePreview.count} contacts` : 'Calculating...'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400 font-medium">Estimated Spend:</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                    {audiencePreview?.estimatedCostFormatted || '₹0.00'}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">
                  Dispatch Schedule
                </label>
                <div className="grid grid-cols-2 gap-2 mb-3">
                  <button
                    type="button"
                    onClick={() => setScheduleType('immediate')}
                    className={`py-2.5 px-3.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer ${
                      scheduleType === 'immediate'
                        ? 'border-slate-900 bg-[#111b21] text-white dark:bg-white dark:text-[#111b21] shadow-xs'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send Immediately</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setScheduleType('later')}
                    className={`py-2.5 px-3.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer ${
                      scheduleType === 'later'
                        ? 'border-slate-900 bg-[#111b21] text-white dark:bg-white dark:text-[#111b21] shadow-xs'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>Schedule Ahead</span>
                  </button>
                </div>

                {scheduleType === 'later' ? (
                  <div className="space-y-2.5 p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200/80 dark:border-slate-700">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {[15, 30, 60, 180].map((mins) => (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => setScheduledMinutesFromNow(mins)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                            scheduledMinutesFromNow === mins
                              ? 'bg-[#111b21] dark:bg-white text-white dark:text-[#111b21] border-slate-900 shadow-2xs font-bold'
                              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {mins < 60 ? `${mins}m` : `${mins / 60}h`}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <span className="text-xs text-slate-500 font-medium">Custom delay:</span>
                      <input
                        type="number"
                        min={1}
                        max={1440}
                        value={scheduledMinutesFromNow}
                        onChange={(e) => setScheduledMinutesFromNow(Math.max(1, parseInt(e.target.value) || 1))}
                        className="w-20 px-2.5 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-slate-400"
                      />
                      <span className="text-xs text-slate-400">minutes</span>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 mt-1">
                    The broadcast will be queued immediately and dispatched across throttling intervals.
                  </p>
                )}
              </div>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsWizardOpen(false)}
                  disabled={isSubmitting}
                  className="px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !selectedTemplateName}
                  className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#111b21] hover:bg-black dark:bg-white dark:text-[#111b21] dark:hover:bg-slate-100 rounded-xl shadow-xs transition cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isSubmitting ? 'Processing...' : scheduleType === 'immediate' ? 'Confirm & Send Now' : 'Confirm & Schedule'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
