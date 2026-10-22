'use client';

import React, { useState, useEffect } from 'react';
import { Customer, Tenant } from '@/types';
import { apiClient } from '@/lib/api';
import {
  Users,
  Filter,
  Download,
  Megaphone,
  CheckCircle2,
  Clock,
  Tag,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  Phone,
  Search
} from 'lucide-react';

interface SegmentsViewProps {
  tenant: Tenant | null;
  onLaunchCampaign: (segmentRules: any) => void;
}

export const SegmentsView: React.FC<SegmentsViewProps> = ({
  tenant,
  onLaunchCampaign,
}) => {
  const [availableTags, setAvailableTags] = useState<{ name: string; count?: number }[]>([]);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [selectedStages, setSelectedStages] = useState<string[]>([]);
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [sessionWindow, setSessionWindow] = useState<'all' | 'active' | 'expired'>('all');
  const [slaBreachedOnly, setSlaBreachedOnly] = useState<boolean>(false);
  const [inactiveDays, setInactiveDays] = useState<string>('');

  const [matchingCustomers, setMatchingCustomers] = useState<Customer[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [estimatedCost, setEstimatedCost] = useState<string>('INR 0.00');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  // Fetch available tags
  useEffect(() => {
    if (!tenant) return;
    const fetchTags = async () => {
      try {
        const res = await apiClient(`/api/tenants/${tenant.slug}/tags`);
        const raw = res.tags || [];
        const parsed = raw.map((t: any) => {
          if (typeof t === 'string') return { name: t };
          return { name: t.name || String(t), count: t.count };
        });
        setAvailableTags(parsed);
      } catch (err) {
        console.error('Failed to load tags:', err);
      }
    };
    fetchTags();
  }, [tenant]);

  // Execute segment query
  const runQuery = async () => {
    if (!tenant) return;
    setIsLoading(true);
    try {
      const res = await apiClient('/api/customers/segment-query', {
        method: 'POST',
        body: JSON.stringify({
          tenantId: tenant.id,
          tags: selectedTags,
          stages: selectedStages,
          statuses: selectedStatus === 'all' ? undefined : [selectedStatus],
          sessionWindow: sessionWindow === 'all' ? undefined : sessionWindow,
          slaBreachedOnly,
          inactiveDays: inactiveDays ? parseInt(inactiveDays) : undefined,
        }),
      });

      setMatchingCustomers(res.customers || []);
      setTotalCount(res.totalCount || 0);
      setEstimatedCost(res.estimatedCostFormatted || `INR ${(res.totalCount * 0.85).toFixed(2)}`);
    } catch (err) {
      console.error('Failed to run segment query:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    runQuery();
  }, [tenant, selectedTags, selectedStages, selectedStatus, sessionWindow, slaBreachedOnly, inactiveDays]);

  const toggleTag = (tag: string) => {
    if (selectedTags.includes(tag)) {
      setSelectedTags(selectedTags.filter((t) => t !== tag));
    } else {
      setSelectedTags([...selectedTags, tag]);
    }
  };

  const toggleStage = (stage: string) => {
    if (selectedStages.includes(stage)) {
      setSelectedStages(selectedStages.filter((s) => s !== stage));
    } else {
      setSelectedStages([...selectedStages, stage]);
    }
  };

  const handleResetFilters = () => {
    setSelectedTags([]);
    setSelectedStages([]);
    setSelectedStatus('all');
    setSessionWindow('all');
    setSlaBreachedOnly(false);
    setInactiveDays('');
  };

  const handleExportCsv = async () => {
    try {
      setExportNotice(null);
      const res = await apiClient('/api/customers/export/csv');
      const blob = new Blob([res.csvContent || 'Name,Phone,Status\n'], { type: 'text/csv' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `whatsapp_audience_${Date.now()}.csv`;
      a.click();
      window.URL.revokeObjectURL(url);
      setExportNotice('Audience CSV exported successfully.');
      setTimeout(() => setExportNotice(null), 4000);
    } catch (err: any) {
      setExportNotice(err.message || 'Failed to export CSV.');
      setTimeout(() => setExportNotice(null), 5000);
    }
  };

  const stagesList = [
    { id: 'new', label: 'New Inquiry' },
    { id: 'contacted', label: 'Contacted' },
    { id: 'qualified', label: 'Qualified' },
    { id: 'proposal', label: 'Proposal Sent' },
    { id: 'won', label: 'Won / Customer' },
    { id: 'lost', label: 'Lost' },
  ];

  return (
    <div className="flex-1 flex flex-col h-full bg-[#f0f2f5] select-none overflow-hidden">
      {/* Top Bar */}
      <div className="px-4 py-2.5 sm:px-6 border-b border-[#e9edef] bg-white flex flex-wrap items-center justify-between gap-2 shrink-0 shadow-xs">
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-[#008069]" />
            <h1 className="text-[15px] sm:text-[17px] font-bold text-[#111b21] tracking-tight">
              Customer Segmentation
            </h1>
          </div>
          <span className="text-xs text-[#54656f] font-mono font-medium">
            {totalCount} contacts
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
          <button
            onClick={handleResetFilters}
            className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#54656f] hover:text-[#111b21] hover:bg-[#f0f2f5] rounded-lg border border-[#d1d7db] transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Reset</span>
          </button>

          <button
            onClick={handleExportCsv}
            className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#54656f] hover:text-[#111b21] hover:bg-[#f0f2f5] rounded-lg border border-[#d1d7db] transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>

          <button
            onClick={() =>
              onLaunchCampaign({
                tags: selectedTags,
                stages: selectedStages,
                statuses: selectedStatus === 'all' ? undefined : [selectedStatus],
                count: totalCount,
              })
            }
            disabled={totalCount === 0}
            className="flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-white bg-[#008069] hover:bg-[#00725c] rounded-lg shadow-xs transition disabled:opacity-50"
          >
            <Megaphone className="w-3.5 h-3.5" />
            <span>Launch</span>
          </button>
        </div>
      </div>

      {/* Main Studio Body */}
      <div className="flex-1 flex flex-col md:flex-row overflow-y-auto md:overflow-hidden p-3 md:p-4 gap-4">
        {/* Left Column: Filter Controls */}
        <div className="w-full md:w-80 bg-white rounded-xl border border-[#e9edef] shadow-xs p-4 flex flex-col md:h-full md:overflow-y-auto shrink-0 space-y-5">
          <div className="flex items-center gap-2 text-xs font-bold text-[#111b21] uppercase tracking-wider pb-2 border-b border-[#e9edef]">
            <Filter className="w-4 h-4 text-[#008069]" />
            <span>Multi-Criteria Filters</span>
          </div>

          {/* Lead Stages */}
          <div>
            <label className="block text-[11px] font-semibold text-[#54656f] uppercase mb-2">
              Lead Stage
            </label>
            <div className="space-y-1.5">
              {stagesList.map((stage) => {
                const isChecked = selectedStages.includes(stage.id);
                return (
                  <label
                    key={stage.id}
                    onClick={() => toggleStage(stage.id)}
                    className={`flex items-center justify-between p-2 rounded-lg border text-xs cursor-pointer transition select-none ${
                      isChecked
                        ? 'border-[#008069] bg-[#008069]/5 text-[#008069] font-medium'
                        : 'border-[#e9edef] hover:bg-[#f5f6f6] text-[#111b21]'
                    }`}
                  >
                    <span>{stage.label}</span>
                    <input
                      type="checkbox"
                      checked={isChecked}
                      readOnly
                      className="accent-[#008069] w-3.5 h-3.5"
                    />
                  </label>
                );
              })}
            </div>
          </div>

          {/* 24-Hour WhatsApp Window */}
          <div>
            <label className="block text-[11px] font-semibold text-[#54656f] uppercase mb-2">
              WhatsApp 24h Window
            </label>
            <div className="grid grid-cols-3 gap-1 bg-[#f0f2f5] p-1 rounded-lg">
              {(['all', 'active', 'expired'] as const).map((mode) => (
                <button
                  key={mode}
                  onClick={() => setSessionWindow(mode)}
                  className={`py-1 text-[11px] font-medium rounded capitalize transition ${
                    sessionWindow === mode
                      ? 'bg-white text-[#008069] shadow-xs font-semibold'
                      : 'text-[#54656f] hover:text-[#111b21]'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          {/* SLA Filter */}
          <div>
            <label
              onClick={() => setSlaBreachedOnly(!slaBreachedOnly)}
              className={`flex items-center justify-between p-2.5 rounded-lg border text-xs cursor-pointer transition select-none ${
                slaBreachedOnly
                  ? 'border-red-400 bg-red-50 text-red-900 font-medium'
                  : 'border-[#e9edef] hover:bg-[#f5f6f6] text-[#111b21]'
              }`}
            >
              <div className="flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
                <span>SLA Breached Contacts Only</span>
              </div>
              <input
                type="checkbox"
                checked={slaBreachedOnly}
                readOnly
                className="accent-red-600 w-3.5 h-3.5"
              />
            </label>
          </div>

          {/* Tags Filter */}
          <div>
            <label className="block text-[11px] font-semibold text-[#54656f] uppercase mb-2">
              Customer Tags
            </label>
            <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
              {availableTags.length === 0 ? (
                <span className="text-xs text-[#8696a0] italic">No tags in database</span>
              ) : (
                availableTags.map((tag, idx) => {
                  const isSelected = selectedTags.includes(tag.name);
                  return (
                    <button
                      key={`${tag.name}-${idx}`}
                      onClick={() => toggleTag(tag.name)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition flex items-center gap-1.5 ${
                        isSelected
                          ? 'bg-[#008069] text-white border-[#008069] shadow-2xs'
                          : 'bg-[#f0f2f5] text-[#54656f] border-[#d1d7db] hover:bg-[#e9edef]'
                      }`}
                    >
                      <span>{tag.name}</span>
                      {tag.count !== undefined && (
                        <span
                          className={`text-[9px] px-1.5 py-0.2 rounded-full font-bold ${
                            isSelected ? 'bg-white/20 text-white' : 'bg-[#e2e8f0] text-[#54656f]'
                          }`}
                        >
                          {tag.count}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Inactivity Threshold */}
          <div>
            <label className="block text-[11px] font-semibold text-[#54656f] uppercase mb-1">
              Inactive For (Days)
            </label>
            <input
              type="number"
              placeholder="e.g. 7 or 30 days"
              value={inactiveDays}
              onChange={(e) => setInactiveDays(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-[#d1d7db] rounded-lg focus:outline-none focus:border-[#008069]"
            />
          </div>
        </div>

        {/* Right Column: Audience Metrics & Customer Table */}
        <div className="flex-1 flex flex-col h-full bg-white rounded-xl border border-[#e9edef] shadow-xs overflow-hidden">
          {/* Top Audience Intelligence Card */}
          <div className="p-4 border-b border-[#e9edef] bg-[#f0f2f5]/50 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white p-3.5 rounded-lg border border-[#e9edef] shadow-xs">
              <div className="text-[11px] font-semibold text-[#54656f] uppercase">
                Audience Reach
              </div>
              <div className="text-2xl font-bold text-[#111b21] mt-1 font-mono">
                {totalCount.toLocaleString()}
              </div>
              <div className="text-[11px] text-[#8696a0] mt-0.5">Verified contacts matching criteria</div>
            </div>

            <div className="bg-white p-3.5 rounded-lg border border-[#e9edef] shadow-xs">
              <div className="text-[11px] font-semibold text-[#54656f] uppercase">
                Estimated Broadcast Spend
              </div>
              <div className="text-2xl font-bold text-[#008069] mt-1 font-mono">
                {estimatedCost}
              </div>
              <div className="text-[11px] text-[#8696a0] mt-0.5">Based on Meta standard tariff</div>
            </div>

            <div className="bg-white p-3.5 rounded-lg border border-[#e9edef] shadow-xs flex flex-col justify-between">
              <div>
                <div className="text-[11px] font-semibold text-[#54656f] uppercase">
                  Delivery Eligibility
                </div>
                <div className="text-xs text-[#111b21] mt-1">
                  Opt-out contacts automatically excluded from dispatch.
                </div>
              </div>
              <div className="text-[11px] text-emerald-700 font-medium flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Zero spam penalty guarantee</span>
              </div>
            </div>
          </div>

          {/* Export notice banner */}
          {exportNotice && (
            <div className="px-4 py-2 bg-emerald-50 border-b border-emerald-200 text-xs text-emerald-800 flex items-center justify-between">
              <span>{exportNotice}</span>
              <button onClick={() => setExportNotice(null)} className="text-emerald-600 hover:text-emerald-800 text-[11px] font-bold">Dismiss</button>
            </div>
          )}

          {/* Customer Table */}
          <div className="flex-1 overflow-auto">
            <table className="w-full min-w-[620px] text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#f0f2f5] text-[#54656f] border-b border-[#e9edef] sticky top-0 font-semibold uppercase text-[11px]">
                  <th className="py-2.5 px-4">Contact</th>
                  <th className="py-2.5 px-4">Phone</th>
                  <th className="py-2.5 px-4">Lead Stage</th>
                  <th className="py-2.5 px-4">Tags</th>
                  <th className="py-2.5 px-4">SLA / Status</th>
                  <th className="py-2.5 px-4">Last Active</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e9edef]">
                {isLoading ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#8696a0]">
                      Recalculating segment audience...
                    </td>
                  </tr>
                ) : matchingCustomers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#8696a0]">
                      No customers match the selected filter criteria.
                    </td>
                  </tr>
                ) : (
                  matchingCustomers.map((cust) => (
                    <tr key={cust._id} className="hover:bg-[#f5f6f6] transition">
                      <td className="py-2.5 px-4 font-semibold text-[#111b21]">
                        {cust.name || 'Unnamed'}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[#54656f]">{cust.phone}</td>
                      <td className="py-2.5 px-4">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#e9edef] text-[#54656f] uppercase">
                          {cust.leadStage || 'new'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="flex flex-wrap gap-1">
                          {(!cust.tags || cust.tags.length === 0) ? (
                            <span className="text-[#8696a0] italic text-[11px]">None</span>
                          ) : (
                            cust.tags.slice(0, 3).map((t, idx) => {
                              const tagName = typeof t === 'string' ? t : (t as any)?.name || String(t);
                              return (
                                <span
                                  key={`${tagName}-${idx}`}
                                  className="px-1.5 py-0.5 rounded text-[10px] bg-[#f0f2f5] text-[#111b21] border border-[#d1d7db]"
                                >
                                  {tagName}
                                </span>
                              );
                            })
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-4">
                        {cust.slaBreached ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-700">
                            SLA Breached
                          </span>
                        ) : (
                          <span className="text-[#54656f] capitalize">{cust.chatStatus || 'open'}</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[11px] text-[#8696a0]">
                        {cust.lastInteraction
                          ? new Date(cust.lastInteraction).toLocaleDateString()
                          : 'Never'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
