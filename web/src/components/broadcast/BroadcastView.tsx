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
    <div className="flex-1 flex flex-col h-full bg-[#f0f2f5] select-none overflow-hidden">
      {/* Header */}
      <div className="px-4 py-2.5 sm:px-6 border-b border-[#e9edef] bg-white flex flex-wrap items-center justify-between gap-2.5 shrink-0 shadow-xs">
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-[#008069]" />
            <h1 className="text-[15px] sm:text-[17px] font-bold text-[#111b21] tracking-tight">
              Broadcast Campaigns
            </h1>
          </div>
          <span className="text-xs text-[#54656f] font-mono font-medium">
            {campaigns.length} campaigns
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchCampaigns}
            className="p-1.5 text-[#54656f] hover:text-[#111b21] hover:bg-[#f0f2f5] rounded-lg border border-[#d1d7db] transition"
            title="Refresh Campaigns"
          >
            <RotateCw className="w-4 h-4" />
          </button>

          <button
            onClick={() => {
              setCampaignName(`Campaign: ${new Date().toLocaleDateString('en-IN')}`);
              setIsWizardOpen(true);
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#008069] hover:bg-[#00725c] rounded-lg shadow-xs transition"
          >
            <Plus className="w-4 h-4" />
            <span>New Campaign</span>
          </button>
        </div>
      </div>

      {/* Main Body */}
      <div className="flex-1 p-3 sm:p-6 overflow-y-auto space-y-4 sm:space-y-6">
        {/* KPI Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="p-4 bg-white rounded-xl border border-[#e9edef] shadow-xs">
            <div className="text-[11px] font-semibold text-[#54656f] uppercase">
              Total Campaigns
            </div>
            <div className="text-2xl font-bold text-[#111b21] mt-1 font-mono">
              {campaigns.length}
            </div>
            <div className="text-[11px] text-[#8696a0] mt-0.5">Automated batch dispatches</div>
          </div>

          <div className="p-4 bg-white rounded-xl border border-[#e9edef] shadow-xs">
            <div className="text-[11px] font-semibold text-[#54656f] uppercase">
              Total Recipients
            </div>
            <div className="text-2xl font-bold text-[#111b21] mt-1 font-mono">
              {campaigns.reduce((acc, c) => acc + (c.totalRecipients || 0), 0).toLocaleString()}
            </div>
            <div className="text-[11px] text-[#8696a0] mt-0.5">Verified WhatsApp numbers reached</div>
          </div>

          <div className="p-4 bg-white rounded-xl border border-[#e9edef] shadow-xs">
            <div className="text-[11px] font-semibold text-[#54656f] uppercase">
              Delivery Success
            </div>
            <div className="text-2xl font-bold text-emerald-700 mt-1 font-mono">
              {deliverySuccessRate}
            </div>
            <div className="text-[11px] text-[#8696a0] mt-0.5">
              {totalRecipients > 0 ? `${totalDelivered} of ${totalRecipients} delivered` : 'No dispatches yet'}
            </div>
          </div>

          <div className="p-4 bg-white rounded-xl border border-[#e9edef] shadow-xs">
            <div className="text-[11px] font-semibold text-[#54656f] uppercase">
              Meta Wallet Balance
            </div>
            <div className="text-2xl font-bold text-[#008069] mt-1 font-mono">
              INR {tenant?.walletBalance.toFixed(2) || '0.00'}
            </div>
            <div className="text-[11px] text-[#8696a0] mt-0.5">Prepaid balance available</div>
          </div>
        </div>

        {/* Campaign History Table */}
        <div className="bg-white rounded-xl border border-[#e9edef] shadow-xs overflow-hidden">
          <div className="h-11 px-5 border-b border-[#e9edef] bg-[#f0f2f5]/60 flex items-center justify-between">
            <span className="text-xs font-bold text-[#111b21] uppercase tracking-wider">
              Campaign History
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#f0f2f5] text-[#54656f] border-b border-[#e9edef] font-semibold uppercase text-[11px]">
                  <th className="py-2.5 px-4">Campaign Name</th>
                  <th className="py-2.5 px-4">Template</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Recipients</th>
                  <th className="py-2.5 px-4">Delivered</th>
                  <th className="py-2.5 px-4">Estimated Spend</th>
                  <th className="py-2.5 px-4">Scheduled For</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e9edef]">
                {isLoading ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-[#8696a0]">
                      Loading campaigns...
                    </td>
                  </tr>
                ) : campaigns.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-[#8696a0]">
                      No broadcast campaigns yet. Click "New Campaign" to schedule your first batch.
                    </td>
                  </tr>
                ) : (
                  campaigns.map((camp) => (
                    <tr key={camp._id} className="hover:bg-[#f5f6f6] transition">
                      <td className="py-3 px-4 font-semibold text-[#111b21]">{camp.name}</td>
                      <td className="py-3 px-4 font-mono text-[11px] text-[#54656f]">
                        {camp.templateName}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                            camp.status === 'COMPLETED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : camp.status === 'RUNNING'
                              ? 'bg-blue-100 text-blue-800'
                              : camp.status === 'SCHEDULED'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-zinc-100 text-zinc-700'
                          }`}
                        >
                          {camp.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono">{camp.totalRecipients || 0}</td>
                      <td className="py-3 px-4 font-mono text-emerald-700">
                        {camp.deliveredCount || 0}
                      </td>
                      <td className="py-3 px-4 font-mono font-medium text-[#008069]">
                        INR {(camp.estimatedCost || 0).toFixed(2)}
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-[#8696a0]">
                        {camp.scheduledAt
                          ? new Date(camp.scheduledAt).toLocaleString()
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full flex flex-col max-h-[90vh] overflow-hidden border border-[#e9edef]">
            <div className="px-5 py-3.5 border-b border-[#e9edef] flex items-center justify-between bg-[#f0f2f5]">
              <div className="flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-[#008069]" />
                <h2 className="text-[15px] font-semibold text-[#111b21]">
                  Launch Broadcast Campaign
                </h2>
              </div>
              <button
                onClick={() => setIsWizardOpen(false)}
                className="w-7 h-7 rounded-full flex items-center justify-center text-[#54656f] hover:bg-[#e9edef] transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleLaunchCampaign} className="p-5 space-y-4 overflow-y-auto flex-1">
              {wizardError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                  <span>{wizardError}</span>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-[#54656f] uppercase mb-1">
                  Campaign Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Festival Dental Checkup Promo"
                  value={campaignName}
                  onChange={(e) => setCampaignName(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-[#d1d7db] rounded-lg focus:outline-none focus:border-[#008069]"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#54656f] uppercase mb-1">
                  Approved Meta WhatsApp Template
                </label>
                <select
                  value={selectedTemplateName}
                  onChange={(e) => setSelectedTemplateName(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-[#d1d7db] rounded-lg bg-white focus:outline-none focus:border-[#008069]"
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
              <div className="p-3.5 bg-[#f0f2f5] rounded-xl border border-[#e9edef] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#54656f]">Matching Target Audience:</span>
                  <span className="font-bold text-[#111b21] font-mono">
                    {audiencePreview ? `${audiencePreview.count} contacts` : 'Calculating...'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#54656f]">Estimated Deductible Spend:</span>
                  <span className="font-bold text-[#008069] font-mono">
                    {audiencePreview?.estimatedCostFormatted || 'INR 0.00'}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#54656f] uppercase mb-1.5">
                  Dispatch Schedule
                </label>
                <div className="grid grid-cols-2 gap-2 mb-2.5">
                  <button
                    type="button"
                    onClick={() => setScheduleType('immediate')}
                    className={`py-2 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                      scheduleType === 'immediate'
                        ? 'border-[#008069] bg-[#008069]/10 text-[#008069]'
                        : 'border-[#d1d7db] bg-white text-[#54656f] hover:bg-slate-50'
                    }`}
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send Immediately</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setScheduleType('later')}
                    className={`py-2 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                      scheduleType === 'later'
                        ? 'border-[#008069] bg-[#008069]/10 text-[#008069]'
                        : 'border-[#d1d7db] bg-white text-[#54656f] hover:bg-slate-50'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>Schedule Ahead</span>
                  </button>
                </div>

                {scheduleType === 'later' ? (
                  <div className="space-y-2 p-3 bg-[#f0f2f5] rounded-lg border border-[#e9edef]">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {[15, 30, 60, 180].map((mins) => (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => setScheduledMinutesFromNow(mins)}
                          className={`px-2.5 py-1 rounded text-xs font-medium border transition ${
                            scheduledMinutesFromNow === mins
                              ? 'bg-[#008069] text-white border-[#008069]'
                              : 'bg-white text-[#54656f] border-[#d1d7db] hover:bg-slate-50'
                          }`}
                        >
                          {mins < 60 ? `${mins}m` : `${mins / 60}h`}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <span className="text-xs text-[#54656f]">Custom delay:</span>
                      <input
                        type="number"
                        min={1}
                        max={1440}
                        value={scheduledMinutesFromNow}
                        onChange={(e) => setScheduledMinutesFromNow(Math.max(1, parseInt(e.target.value) || 1))}
                        className="w-20 px-2 py-1 text-xs border border-[#d1d7db] rounded-md bg-white focus:outline-none focus:border-[#008069]"
                      />
                      <span className="text-xs text-[#54656f]">minutes</span>
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-[#8696a0]">
                    The broadcast will be queued immediately and dispatched across throttling intervals.
                  </p>
                )}
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#e9edef]">
                <button
                  type="button"
                  onClick={() => setIsWizardOpen(false)}
                  disabled={isSubmitting}
                  className="px-3 py-1.5 text-xs text-[#54656f] hover:bg-[#e9edef] rounded-md transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !selectedTemplateName}
                  className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-[#008069] hover:bg-[#00725c] rounded-md transition disabled:opacity-50"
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
