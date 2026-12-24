'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Mail,
  MessageSquare,
  Phone,
  RefreshCw,
  Search,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { hqFetch } from '@/lib/hqApi';

export type HqLeadSource =
  | 'contact_form'
  | 'plan_quiz'
  | 'waitlist'
  | 'custom_quote'
  | 'billing_fallback';

export type HqLeadStatus = 'new' | 'contacted' | 'qualified' | 'converted' | 'archived';

export interface HqWebsiteLead {
  _id: string;
  source: HqLeadSource;
  name: string;
  email?: string;
  phone?: string;
  businessName?: string;
  vertical?: string;
  branchCount?: string;
  teamSize?: string;
  recommendedPlanId?: string;
  quizAnswers?: Record<string, unknown>;
  message?: string;
  status: HqLeadStatus;
  linkedUserId?: string | null;
  referrerUrl?: string;
  notes?: string;
  createdAt: string;
}

interface HqLeadsPanelProps {
  registeredUsersCount?: number;
  unconvertedUsersCount?: number;
  onNotice: (msg: string) => void;
  onRefreshOverview?: () => Promise<void>;
}

const SOURCE_LABELS: Record<HqLeadSource, string> = {
  contact_form: 'Contact Form',
  plan_quiz: 'Plan Quiz',
  waitlist: 'Waitlist / Sales',
  custom_quote: 'Custom Quote',
  billing_fallback: 'Priority Activation',
};

const STATUS_OPTIONS: HqLeadStatus[] = ['new', 'contacted', 'qualified', 'converted', 'archived'];

export default function HqLeadsPanel({
  registeredUsersCount,
  unconvertedUsersCount,
  onNotice,
  onRefreshOverview,
}: HqLeadsPanelProps) {
  const [leads, setLeads] = useState<HqWebsiteLead[]>([]);
  const [countsByStatus, setCountsByStatus] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [selectedLead, setSelectedLead] = useState<HqWebsiteLead | null>(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);

  const fetchLeads = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (sourceFilter !== 'all') qs.set('source', sourceFilter);
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      if (search.trim()) qs.set('search', search.trim());
      qs.set('limit', '60');
      const res = await hqFetch<{
        leads: HqWebsiteLead[];
        countsByStatus: Record<string, number>;
      }>(`/leads?${qs.toString()}`);
      if (res.ok) {
        setLeads(res.data.leads || []);
        setCountsByStatus(res.data.countsByStatus || {});
      }
    } finally {
      setLoading(false);
    }
  }, [sourceFilter, statusFilter, search]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchLeads();
    }, 200);
    return () => window.clearTimeout(timer);
  }, [fetchLeads]);

  const handleUpdateLead = async (
    leadId: string,
    patch: { status?: HqLeadStatus; notes?: string }
  ) => {
    setSavingId(leadId);
    try {
      const res = await hqFetch<{ lead?: HqWebsiteLead; error?: string }>(`/leads/${leadId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      if (res.ok && res.data.lead) {
        setLeads((prev) => prev.map((l) => (l._id === leadId ? res.data.lead! : l)));
        if (selectedLead?._id === leadId) {
          setSelectedLead(res.data.lead);
        }
        onNotice('Lead updated');
        if (onRefreshOverview) await onRefreshOverview();
        await fetchLeads();
      } else {
        onNotice(res.data.error || 'Failed to update lead');
      }
    } finally {
      setSavingId(null);
    }
  };

  const totalLeads = Object.values(countsByStatus).reduce((sum, n) => sum + Number(n || 0), 0);

  return (
    <div className="space-y-3">
      {/* Funnel KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-3.5">
          <div className="flex items-center justify-between text-[12px] text-[#5c6670] dark:text-[#9ca3af]">
            <span>Registered Accounts</span>
            <Users className="h-4 w-4" />
          </div>
          <div className="mt-1.5 text-[20px] font-semibold tabular-nums">
            {registeredUsersCount ?? '—'}
          </div>
        </div>

        <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-3.5">
          <div className="flex items-center justify-between text-[12px] text-[#5c6670] dark:text-[#9ca3af]">
            <span>Unconverted Signups</span>
            <UserCheck className="h-4 w-4" />
          </div>
          <div className="mt-1.5 text-[20px] font-semibold tabular-nums">
            {unconvertedUsersCount ?? '—'}
          </div>
        </div>

        <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-3.5">
          <div className="flex items-center justify-between text-[12px] text-[#5c6670] dark:text-[#9ca3af]">
            <span>Total Website Leads</span>
            <MessageSquare className="h-4 w-4" />
          </div>
          <div className="mt-1.5 text-[20px] font-semibold tabular-nums">{totalLeads}</div>
        </div>

        <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-3.5">
          <div className="flex items-center justify-between text-[12px] text-[#5c6670] dark:text-[#9ca3af]">
            <span>New Leads Pending</span>
            <CheckCircle2 className="h-4 w-4" />
          </div>
          <div className="mt-1.5 text-[20px] font-semibold tabular-nums">
            {countsByStatus.new ?? 0}
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: 'All Sources' },
              { id: 'contact_form', label: 'Contact' },
              { id: 'plan_quiz', label: 'Plan Quiz' },
              { id: 'waitlist', label: 'Waitlist / Sales' },
              { id: 'billing_fallback', label: 'Activation Requests' },
              { id: 'custom_quote', label: 'Custom Quote' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSourceFilter(item.id)}
              className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold transition-colors ${
                sourceFilter === item.id
                  ? 'bg-[#111827] dark:bg-white text-white dark:text-[#111827]'
                  : 'bg-black/[0.04] dark:bg-white/[0.06] text-[#5c6670] dark:text-[#9ca3af]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 px-2.5 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1b1e26] text-[12px]"
          >
            <option value="all">All Statuses</option>
            {STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st.charAt(0).toUpperCase() + st.slice(1)} ({countsByStatus[st] ?? 0})
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5 h-8 px-2.5 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-black/[0.02] dark:bg-white/[0.04]">
            <Search className="h-3.5 w-3.5 text-[#5c6670] dark:text-[#9ca3af]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, phone"
              className="w-40 sm:w-48 bg-transparent text-[12px] outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="p-0.5"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => void fetchLeads()}
            className="h-8 px-2.5 rounded-xl border border-black/[0.1] dark:border-white/[0.12] text-[12px] font-semibold inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Leads Table + Detail Split */}
      <div className="flex flex-col lg:flex-row gap-3 items-start">
        <div className="flex-1 min-w-0 w-full rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="border-b border-black/[0.08] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.02]">
                  <th className="py-2.5 px-3 text-left font-semibold border-r border-black/[0.06] dark:border-white/[0.06]">
                    Lead
                  </th>
                  <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.06]">
                    Source
                  </th>
                  <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.06]">
                    Vertical / Plan
                  </th>
                  <th className="py-2.5 px-3 text-center font-semibold border-r border-black/[0.06] dark:border-white/[0.06]">
                    Status
                  </th>
                  <th className="py-2.5 px-3 text-center font-semibold">Received</th>
                </tr>
              </thead>
              <tbody>
                {loading && leads.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-[#5c6670] dark:text-[#9ca3af]">
                      <Loader2 className="h-4 w-4 animate-spin inline mr-2" />
                      Loading website leads...
                    </td>
                  </tr>
                ) : leads.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-[#5c6670] dark:text-[#9ca3af]">
                      No leads match this filter yet.
                    </td>
                  </tr>
                ) : (
                  leads.map((lead) => (
                    <tr
                      key={lead._id}
                      onClick={() => {
                        setSelectedLead(lead);
                        setNotesDraft(lead.notes || '');
                      }}
                      className={`border-b border-black/[0.06] dark:border-white/[0.06] last:border-b-0 cursor-pointer transition-colors ${
                        selectedLead?._id === lead._id
                          ? 'bg-black/[0.04] dark:bg-white/[0.06]'
                          : 'hover:bg-black/[0.02] dark:hover:bg-white/[0.03]'
                      }`}
                    >
                      <td className="py-2.5 px-3 align-middle border-r border-black/[0.06] dark:border-white/[0.06]">
                        <div className="font-semibold text-[#111827] dark:text-white">
                          {lead.name}
                          {lead.businessName ? ` · ${lead.businessName}` : ''}
                        </div>
                        <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af] flex flex-wrap gap-2 mt-0.5">
                          {lead.phone && (
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Phone className="h-3 w-3" />
                              {lead.phone}
                            </span>
                          )}
                          {lead.email && (
                            <span className="inline-flex items-center gap-1">
                              <Mail className="h-3 w-3" />
                              {lead.email}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 align-middle text-center border-r border-black/[0.06] dark:border-white/[0.06]">
                        <span className="px-2 py-0.5 rounded-md bg-black/[0.05] dark:bg-white/[0.08] text-[11px] font-medium">
                          {SOURCE_LABELS[lead.source] || lead.source}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 align-middle text-center border-r border-black/[0.06] dark:border-white/[0.06]">
                        <div className="capitalize">
                          {(lead.vertical || 'general').replace(/_/g, ' ')}
                        </div>
                        {lead.recommendedPlanId && (
                          <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af] uppercase">
                            {lead.recommendedPlanId.replace(/_/g, ' ')}
                          </div>
                        )}
                      </td>
                      <td
                        className="py-2.5 px-3 align-middle text-center border-r border-black/[0.06] dark:border-white/[0.06]"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <select
                          value={lead.status}
                          disabled={savingId === lead._id}
                          onChange={(e) =>
                            void handleUpdateLead(lead._id, {
                              status: e.target.value as HqLeadStatus,
                            })
                          }
                          className="h-7 px-2 rounded-lg border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1b1e26] text-[11px] font-semibold capitalize"
                        >
                          {STATUS_OPTIONS.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-3 align-middle text-center text-[11px] text-[#5c6670] dark:text-[#9ca3af] tabular-nums">
                        {new Date(lead.createdAt).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {selectedLead && (
          <aside className="w-full lg:w-[340px] shrink-0 rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-[14px] font-semibold">{selectedLead.name}</h3>
                {selectedLead.businessName && (
                  <p className="text-[12px] text-[#5c6670] dark:text-[#9ca3af]">
                    {selectedLead.businessName}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedLead(null)}
                aria-label="Close lead details"
                className="p-1 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="text-[12px] space-y-1.5 border-t border-black/[0.06] dark:border-white/[0.06] pt-3">
              <div>
                <span className="text-[#5c6670] dark:text-[#9ca3af]">Source: </span>
                <span className="font-medium">
                  {SOURCE_LABELS[selectedLead.source] || selectedLead.source}
                </span>
              </div>
              {selectedLead.vertical && (
                <div>
                  <span className="text-[#5c6670] dark:text-[#9ca3af]">Vertical: </span>
                  <span className="font-medium capitalize">
                    {selectedLead.vertical.replace(/_/g, ' ')}
                  </span>
                </div>
              )}
              {selectedLead.recommendedPlanId && (
                <div>
                  <span className="text-[#5c6670] dark:text-[#9ca3af]">Matched Plan: </span>
                  <span className="font-medium uppercase">
                    {selectedLead.recommendedPlanId.replace(/_/g, ' ')}
                  </span>
                </div>
              )}
              {selectedLead.branchCount && (
                <div>
                  <span className="text-[#5c6670] dark:text-[#9ca3af]">Scale / Branches: </span>
                  <span>{selectedLead.branchCount}</span>
                </div>
              )}
              {selectedLead.teamSize && (
                <div>
                  <span className="text-[#5c6670] dark:text-[#9ca3af]">Team Size: </span>
                  <span>{selectedLead.teamSize}</span>
                </div>
              )}
            </div>

            {selectedLead.message && (
              <div className="rounded-xl bg-black/[0.03] dark:bg-white/[0.04] p-2.5 text-[12px] whitespace-pre-wrap">
                {selectedLead.message}
              </div>
            )}

            {selectedLead.quizAnswers && Object.keys(selectedLead.quizAnswers).length > 0 && (
              <div className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] p-2.5 text-[11px] space-y-1">
                <div className="font-semibold text-[#5c6670] dark:text-[#9ca3af]">
                  Quiz Responses
                </div>
                {Object.entries(selectedLead.quizAnswers).map(([k, v]) => (
                  <div key={k}>
                    <span className="capitalize">{k}: </span>
                    <span className="font-medium">{String(v)}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-[11px] font-semibold text-[#5c6670] dark:text-[#9ca3af]">
                Internal HQ Notes
              </label>
              <textarea
                rows={3}
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                placeholder="Call outcome, demo scheduled, payment link sent..."
                className="w-full rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#1b1e26] p-2 text-[12px] outline-none"
              />
              <button
                type="button"
                disabled={savingId === selectedLead._id}
                onClick={() =>
                  void handleUpdateLead(selectedLead._id, {
                    notes: notesDraft,
                  })
                }
                className="w-full h-8 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-[12px] font-semibold disabled:opacity-50"
              >
                {savingId === selectedLead._id ? 'Saving...' : 'Save Note'}
              </button>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
