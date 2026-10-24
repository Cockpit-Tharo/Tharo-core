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
    <div className="flex-1 flex flex-col h-full bg-transparent select-none overflow-hidden font-sans">
      {/* ── 1. SUB-HEADER: MONOCHROME PILL & SEGMENTED HIERARCHY ── */}
      <div className="px-5 md:px-8 pt-5 pb-3 shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/60 dark:border-slate-800/80">
        {/* Category Filters in Matte-Black Pill Segmented Controller */}
        <div className="flex items-center gap-1 overflow-x-auto scrollbar-none p-1.5 rounded-[22px] bg-slate-100/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 w-fit">
          {[
            { id: 'all', label: 'All Leads & Cohorts' },
            { id: 'active', label: '24h Active Window' },
            { id: 'sla', label: 'SLA Escalations' }
          ].map((tab) => {
            const isActive = tab.id === 'all' ? (sessionWindow === 'all' && !slaBreachedOnly) : tab.id === 'active' ? sessionWindow === 'active' : slaBreachedOnly;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  if (tab.id === 'all') {
                    setSessionWindow('all');
                    setSlaBreachedOnly(false);
                  } else if (tab.id === 'active') {
                    setSessionWindow('active');
                    setSlaBreachedOnly(false);
                  } else {
                    setSlaBreachedOnly(true);
                  }
                }}
                className={`px-5 py-2 text-xs sm:text-[13px] font-semibold rounded-[16px] transition-all duration-200 cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-[#111b21] dark:bg-white text-white dark:text-[#111b21] shadow-xs font-bold scale-[1.01]'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-white/80 dark:hover:bg-slate-700/60'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tactile System Status & Actions */}
        <div className="flex items-center gap-2 flex-wrap text-xs">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs text-[11px] font-semibold text-slate-700 dark:text-slate-300">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span>{totalCount} Contacts Matched</span>
          </div>

          <button
            onClick={handleResetFilters}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/50 transition cursor-pointer"
            title="Reset Filters"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
            <span>Reset</span>
          </button>

          <button
            onClick={handleExportCsv}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/50 transition cursor-pointer"
            title="Export CSV"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>Export CSV</span>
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
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#111b21] hover:bg-black text-white dark:bg-white dark:text-[#111b21] dark:hover:bg-slate-100 shadow-xs transition cursor-pointer disabled:opacity-50"
          >
            <Megaphone className="w-4 h-4" />
            <span>Launch Campaign</span>
          </button>
        </div>
      </div>

      {/* ── 2. MAIN BENTO WORKSPACE BODY ── */}
      <div className="flex-1 flex flex-col md:flex-row overflow-y-auto md:overflow-hidden p-5 md:p-8 gap-6">
        {/* Left Column: Filter Controls in Bento Squircle Card */}
        <div className="w-full md:w-80 bg-white dark:bg-slate-800/90 rounded-[24px] border border-slate-200/80 dark:border-slate-700/80 shadow-bento p-5 flex flex-col md:h-full md:overflow-y-auto shrink-0 space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-700/80">
            <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
              <Filter className="w-4 h-4 text-slate-500" />
              <span>Audience Filters</span>
            </span>
            <span className="text-[10px] text-slate-400 font-medium">Multi-Criteria</span>
          </div>

          {/* Lead Stages */}
          <div>
            <label className="block text-[11px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider mb-2">
              Lead Stage
            </label>
            <div className="space-y-1.5">
              {stagesList.map((stage) => {
                const isChecked = selectedStages.includes(stage.id);
                return (
                  <label
                    key={stage.id}
                    onClick={() => toggleStage(stage.id)}
                    className={`flex items-center justify-between p-2.5 rounded-xl border text-xs cursor-pointer transition select-none ${
                      isChecked
                        ? 'border-slate-900 bg-[#111b21] text-white dark:bg-white dark:text-[#111b21] font-semibold shadow-2xs'
                        : 'border-slate-200/80 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/60 hover:bg-slate-100/80 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <span>{stage.label}</span>
                    <input
                      type="checkbox"
                      checked={isChecked}
                      readOnly
                      className="accent-[#111b21] w-3.5 h-3.5"
                    />
                  </label>
                );
              })}
            </div>
          </div>

          {/* 24-Hour WhatsApp Window */}
          <div>
            <label className="block text-[11px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider mb-2">
              WhatsApp 24h Window
            </label>
            <div className="grid grid-cols-3 gap-1 bg-slate-100/80 dark:bg-slate-900 p-1 rounded-xl border border-slate-200/80 dark:border-slate-700">
              {(['all', 'active', 'expired'] as const).map((mode) => (
                <button
                  key={mode}
                  onClick={() => setSessionWindow(mode)}
                  className={`py-1.5 text-xs font-semibold rounded-lg capitalize transition cursor-pointer ${
                    sessionWindow === mode
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs font-bold'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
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
              className={`flex items-center justify-between p-3 rounded-xl border text-xs cursor-pointer transition select-none ${
                slaBreachedOnly
                  ? 'border-rose-400 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200 font-semibold shadow-2xs'
                  : 'border-slate-200/80 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/60 hover:bg-slate-100/80 text-slate-700 dark:text-slate-200'
              }`}
            >
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-500" />
                <span>SLA Breached Only</span>
              </div>
              <input
                type="checkbox"
                checked={slaBreachedOnly}
                readOnly
                className="accent-rose-600 w-3.5 h-3.5"
              />
            </label>
          </div>

          {/* Tags Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider mb-2">
              Customer Tags
            </label>
            <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
              {availableTags.length === 0 ? (
                <span className="text-xs text-slate-400 italic">No tags in database</span>
              ) : (
                availableTags.map((tag, idx) => {
                  const isSelected = selectedTags.includes(tag.name);
                  return (
                    <button
                      key={`${tag.name}-${idx}`}
                      onClick={() => toggleTag(tag.name)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition flex items-center gap-1.5 cursor-pointer ${
                        isSelected
                          ? 'bg-[#111b21] dark:bg-white text-white dark:text-[#111b21] border-slate-900 shadow-2xs font-bold'
                          : 'bg-slate-100/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200/70'
                      }`}
                    >
                      <span>{tag.name}</span>
                      {tag.count !== undefined && (
                        <span
                          className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                            isSelected ? 'bg-white/20 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400'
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
            <label className="block text-[11px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider mb-1.5">
              Inactive For (Days)
            </label>
            <input
              type="number"
              placeholder="e.g. 7 or 30 days"
              value={inactiveDays}
              onChange={(e) => setInactiveDays(e.target.value)}
              className="w-full px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white outline-none focus:border-slate-400 transition"
            />
          </div>
        </div>

        {/* Right Column: Audience Metrics & Customer Table */}
        <div className="flex-1 flex flex-col h-full bg-white dark:bg-slate-800/90 rounded-[24px] border border-slate-200/80 dark:border-slate-700/80 shadow-bento overflow-hidden">
          {/* Top Audience Intelligence Bento Cards */}
          <div className="p-5 border-b border-slate-100 dark:border-slate-700/80 bg-slate-50/50 dark:bg-slate-900/40 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700 shadow-2xs flex flex-col justify-between">
              <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                Audience Reach
              </div>
              <div className="text-3xl font-extrabold text-slate-900 dark:text-white mt-1 font-mono">
                {totalCount.toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Verified contacts matching criteria</div>
            </div>

            <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700 shadow-2xs flex flex-col justify-between">
              <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                Estimated Broadcast Spend
              </div>
              <div className="text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1 font-mono">
                {estimatedCost}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Based on Meta standard tariff</div>
            </div>

            <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700 shadow-2xs flex flex-col justify-between">
              <div>
                <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  Delivery Eligibility
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  Opt-out contacts automatically excluded.
                </div>
              </div>
              <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1 mt-2">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Zero spam penalty guarantee</span>
              </div>
            </div>
          </div>

          {/* Export notice banner */}
          {exportNotice && (
            <div className="px-5 py-2.5 bg-emerald-50 dark:bg-emerald-950/40 border-b border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between">
              <span>{exportNotice}</span>
              <button onClick={() => setExportNotice(null)} className="text-emerald-600 hover:text-emerald-800 text-[11px] font-bold">Dismiss</button>
            </div>
          )}

          {/* Customer Table */}
          <div className="flex-1 overflow-auto">
            <table className="w-full min-w-[620px] text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/80 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-700/80 sticky top-0 font-bold uppercase text-[11px] tracking-wider z-10">
                  <th className="py-3 px-5">Contact</th>
                  <th className="py-3 px-5">Phone</th>
                  <th className="py-3 px-5">Lead Stage</th>
                  <th className="py-3 px-5">Tags</th>
                  <th className="py-3 px-5">SLA / Status</th>
                  <th className="py-3 px-5">Last Active</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                {isLoading ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400">
                      Recalculating segment audience...
                    </td>
                  </tr>
                ) : matchingCustomers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-16 text-center text-slate-400">
                      <Users className="w-10 h-10 mx-auto mb-2 opacity-30 text-slate-400" />
                      <div className="font-bold text-sm text-slate-700 dark:text-slate-300">No contacts match filter criteria</div>
                      <div className="text-xs text-slate-400 mt-1">Try relaxing tags or lead stage requirements.</div>
                    </td>
                  </tr>
                ) : (
                  matchingCustomers.map((cust) => (
                    <tr key={cust._id} className="hover:bg-slate-50/60 dark:hover:bg-slate-700/30 transition">
                      <td className="py-3 px-5 font-bold text-slate-900 dark:text-white">
                        {cust.name || 'Unnamed'}
                      </td>
                      <td className="py-3 px-5 font-mono text-slate-500 dark:text-slate-400">{cust.phone}</td>
                      <td className="py-3 px-5">
                        <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                          {cust.leadStage || 'new'}
                        </span>
                      </td>
                      <td className="py-3 px-5">
                        <div className="flex flex-wrap gap-1">
                          {(!cust.tags || cust.tags.length === 0) ? (
                            <span className="text-slate-400 italic text-xs">None</span>
                          ) : (
                            cust.tags.slice(0, 3).map((t, idx) => {
                              const tagName = typeof t === 'string' ? t : (t as any)?.name || String(t);
                              return (
                                <span
                                  key={`${tagName}-${idx}`}
                                  className="px-2 py-0.5 rounded-lg text-[10px] font-medium bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-600"
                                >
                                  {tagName}
                                </span>
                              );
                            })
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-5">
                        {cust.slaBreached ? (
                          <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200/60 flex items-center gap-1 w-fit">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                            <span>SLA Breached</span>
                          </span>
                        ) : (
                          <span className="text-slate-600 dark:text-slate-400 capitalize text-xs">{cust.chatStatus || 'open'}</span>
                        )}
                      </td>
                      <td className="py-3 px-5 font-mono text-slate-400 text-xs">
                        {cust.lastInteraction
                          ? new Date(cust.lastInteraction).toLocaleDateString('en-IN', { dateStyle: 'medium' })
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
