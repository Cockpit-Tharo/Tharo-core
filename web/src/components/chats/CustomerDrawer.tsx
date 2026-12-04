'use client';

import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Customer, Tenant } from '@/types';
import { apiClient } from '@/lib/api';
import { useBranch } from '@/context/BranchContext';
import { getVerticalWhatsAppProfile } from './verticalWhatsAppPresets';
import { CallRecord } from '@/types/realEstate';
import { CallWorkflowModal } from '../real_estate/clients/CallWorkflowModal';
import {
  formatCallDuration,
  formatSentimentLabel,
  formatShortDateTime
} from '../real_estate/clients/clientHelpers';
import styles from './ChatsView.module.css';
import {
  X,
  Phone,
  AlertTriangle,
  RotateCcw,
  CreditCard,
  PhoneCall,
  Target,
  Activity,
  FileSpreadsheet,
  Play,
  Megaphone,
  ChevronDown,
  ChevronUp,
  Volume2
} from 'lucide-react';
import { RoleGuard } from '../auth/RoleGuard';
import { SalonSelect } from '../salon/shared/SalonSelect';
import {
  getAgentInitials,
  resolveAssigneeObject,
  resolveCollaboratorIds,
  TeamAgentOption,
} from './ChatAssignmentControls';

interface CustomerDrawerProps {
  customer: Customer;
  tenant: Tenant | null;
  onClose: () => void;
  onCustomerUpdated: (updatedCustomer: Customer) => void;
  leadAssignmentEnabled?: boolean;
  teamAgents?: TeamAgentOption[];
  onAssignAgent?: (agentId: string | null, chatQueue?: string) => Promise<void>;
  onUpdateCollaborators?: (collaboratorIds: string[]) => Promise<void>;
}

export const CustomerDrawer: React.FC<CustomerDrawerProps> = ({
  customer,
  tenant,
  onClose,
  onCustomerUpdated,
  leadAssignmentEnabled = false,
  teamAgents = [],
  onAssignAgent,
  onUpdateCollaborators,
}) => {
  const { activeVertical } = useBranch();
  const verticalProfile = getVerticalWhatsAppProfile(activeVertical || tenant?.vertical);
  const [isDark, setIsDark] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false
  );
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const sync = () => setIsDark(document.documentElement.classList.contains('dark'));
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  const [newTag, setNewTag] = useState('');
  const [currentStatus, setCurrentStatus] = useState(customer.chatStatus || 'open');
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [quickPaymentNotice, setQuickPaymentNotice] = useState<string | null>(null);
  const [isQuickActionLoading, setIsQuickActionLoading] = useState(false);
  const [availableWorkflows, setAvailableWorkflows] = useState<Array<{ _id: string; name: string; enabled: boolean }>>([]);
  const [selectedWorkflowId, setSelectedWorkflowId] = useState('');
  const [customerRuns, setCustomerRuns] = useState<Array<{ _id: string; workflowName: string; status: string; startedAt: string }>>([]);
  const [campaignHistory, setCampaignHistory] = useState<Array<{ id: string; campaignName: string; templateName: string; status: string; executedAt: string }>>([]);
  const [isEnrollingWorkflow, setIsEnrollingWorkflow] = useState(false);
  const [callHistory, setCallHistory] = useState<CallRecord[]>([]);
  const [liveAnalytics, setLiveAnalytics] = useState<any>(null);
  const [expandedCallIds, setExpandedCallIds] = useState<Record<string, boolean>>({});
  const [callModalState, setCallModalState] = useState<{ open: boolean; mode: 'twilio' | 'manual' }>({
    open: false,
    mode: 'twilio'
  });

  const fetchCallHistory = React.useCallback(() => {
    if (!customer._id) return;
    apiClient(
      `/api/telephony/calls?customerId=${encodeURIComponent(
        customer._id
      )}&phone=${encodeURIComponent(customer.phone || '')}`
    )
      .then((res) => {
        setCallHistory(Array.isArray(res?.calls) ? res.calls : []);
      })
      .catch(() => {});
  }, [customer._id, customer.phone]);

  useEffect(() => {
    let active = true;
    fetchCallHistory();

    const fetchDossierAnalytics = () => {
      if (!customer._id) return;
      const qs = tenant?.id
        ? `?tenantId=${encodeURIComponent(tenant.id)}&format=json`
        : '?format=json';
      apiClient<{ analytics?: any }>(`/api/customers/${customer._id}/export${qs}`)
        .then((res) => {
          if (active && res?.analytics) setLiveAnalytics(res.analytics);
        })
        .catch(() => {});
    };

    fetchDossierAnalytics();

    const onMetaUpdate = () => {
      if (active) {
        fetchCallHistory();
        fetchDossierAnalytics();
      }
    };
    window.addEventListener('tharo:metadata_updated', onMetaUpdate);

    apiClient('/api/workflows')
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res.workflows) ? res.workflows : [];
        setAvailableWorkflows(list);
        if (list.length > 0) setSelectedWorkflowId(list[0]._id);
      })
      .catch(() => {});

    apiClient(`/api/workflows/runs/customer/${customer._id}`)
      .then((res) => {
        if (!active) return;
        setCustomerRuns(Array.isArray(res.runs) ? res.runs : []);
      })
      .catch(() => {});

    apiClient(`/api/campaigns/customer/${customer._id}/history`)
      .then((res) => {
        if (!active) return;
        setCampaignHistory(Array.isArray(res.history) ? res.history : []);
      })
      .catch(() => {});

    return () => {
      active = false;
      window.removeEventListener('tharo:metadata_updated', onMetaUpdate);
    };
  }, [customer._id, fetchCallHistory]);

  const handleRunWorkflowForCustomer = async () => {
    if (!selectedWorkflowId) return;
    setIsEnrollingWorkflow(true);
    setQuickPaymentNotice(null);
    try {
      const res = await apiClient(`/api/workflows/${selectedWorkflowId}/enroll`, {
        method: 'POST',
        body: JSON.stringify({ customerIds: [customer._id] })
      });
      setQuickPaymentNotice(res.message || 'Workflow launched for contact');
      setTimeout(() => setQuickPaymentNotice(null), 4000);
      const runsRes = await apiClient(`/api/workflows/runs/customer/${customer._id}`);
      setCustomerRuns(Array.isArray(runsRes.runs) ? runsRes.runs : []);
    } catch (err: unknown) {
      setQuickPaymentNotice(err instanceof Error ? err.message : 'Could not launch workflow');
      setTimeout(() => setQuickPaymentNotice(null), 4000);
    } finally {
      setIsEnrollingWorkflow(false);
    }
  };

  const handleSendPaymentLink = async () => {
    setIsQuickActionLoading(true);
    setQuickPaymentNotice(null);
    try {
      await apiClient('/api/payments/razorpay/create-link', {
        method: 'POST',
        body: JSON.stringify({
          customerId: customer._id,
          amount: 500,
          description: 'Consultation & Service Deposit',
          customerPhone: customer.phone,
          customerName: customer.name,
          notifyViaWhatsApp: true
        })
      });
      setQuickPaymentNotice('Payment link sent via WhatsApp!');
      setTimeout(() => setQuickPaymentNotice(null), 4000);
    } catch (err: any) {
      setQuickPaymentNotice(err.message || 'Payment link creation failed');
      setTimeout(() => setQuickPaymentNotice(null), 4000);
    } finally {
      setIsQuickActionLoading(false);
    }
  };

  const handleSyncMetaCAPI = async () => {
    setIsQuickActionLoading(true);
    setQuickPaymentNotice(null);
    try {
      await apiClient('/api/meta-ads/capi/event', {
        method: 'POST',
        body: JSON.stringify({
          eventName: 'QualifiedLead',
          customerId: customer._id,
          userPhone: customer.phone,
          value: 1000,
          currency: 'INR'
        })
      });
      setQuickPaymentNotice('Synced Qualified Lead with Meta CAPI!');
      setTimeout(() => setQuickPaymentNotice(null), 4000);
    } catch (err: any) {
      setQuickPaymentNotice(err.message || 'CAPI sync failed');
      setTimeout(() => setQuickPaymentNotice(null), 4000);
    } finally {
      setIsQuickActionLoading(false);
    }
  };

  const handleWhatsAppCallInvite = async () => {
    setIsQuickActionLoading(true);
    setQuickPaymentNotice(null);
    try {
      await apiClient('/api/telephony/whatsapp/send-call-invite', {
        method: 'POST',
        body: JSON.stringify({
          tenantId: tenant?.id,
          toPhone: customer.phone,
          agentName: 'Customer Support Lead',
          slotText: 'now or in next 15 minutes'
        })
      });
      setQuickPaymentNotice('Call invitation button sent on WhatsApp!');
      setTimeout(() => setQuickPaymentNotice(null), 4000);
    } catch (err: any) {
      setQuickPaymentNotice(err.message || 'Call invite failed');
      setTimeout(() => setQuickPaymentNotice(null), 4000);
    } finally {
      setIsQuickActionLoading(false);
    }
  };

  const handleExportCsv = async () => {
    setIsQuickActionLoading(true);
    setQuickPaymentNotice(null);
    try {
      const qs = tenant?.id ? `?tenantId=${encodeURIComponent(tenant.id)}` : '';
      const res = await apiClient<string>(`/api/customers/${customer._id}/export${qs}`);
      const csvContent = typeof res === 'string' ? res : (res as any)?.csvContent || '';
      const safeName = (customer.name || customer.phone || 'client').replace(/[^a-z0-9_-]+/gi, '_');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeName}_full_dossier_${Date.now()}.csv`;
      a.click();
      window.URL.revokeObjectURL(url);
      setQuickPaymentNotice('Full client profile, summary & chat exported.');
      setTimeout(() => setQuickPaymentNotice(null), 3000);
    } catch (err: any) {
      setQuickPaymentNotice(err.message || 'Client Export failed');
      setTimeout(() => setQuickPaymentNotice(null), 3000);
    } finally {
      setIsQuickActionLoading(false);
    }
  };

  const handleAddTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTag.trim()) return;

    try {
      setErrorNotice(null);
      const url = tenant ? `/api/customers/${customer._id}/tags?tenantId=${tenant.id}` : `/api/customers/${customer._id}/tags`;
      const res = await apiClient(url, {
        method: 'POST',
        body: JSON.stringify({ tag: newTag.trim(), tenantId: tenant?.id }),
      });
      setNewTag('');
      onCustomerUpdated(res.customer || { ...customer, tags: res.tags || customer.tags });
    } catch (err: any) {
      setErrorNotice(err.message || 'Failed to add label');
    }
  };

  const handleRemoveTag = async (tagToRemove: string) => {
    try {
      setErrorNotice(null);
      const url = tenant
        ? `/api/customers/${customer._id}/tags/${encodeURIComponent(tagToRemove)}?tenantId=${tenant.id}`
        : `/api/customers/${customer._id}/tags/${encodeURIComponent(tagToRemove)}`;
      const res = await apiClient(url, { method: 'DELETE' });
      onCustomerUpdated(res.customer || { ...customer, tags: res.tags || customer.tags.filter(t => t !== tagToRemove) });
    } catch (err: any) {
      setErrorNotice(err.message || 'Failed to remove label');
    }
  };

  const handleStatusChange = async (status: string) => {
    setCurrentStatus(status as any);
    try {
      setErrorNotice(null);
      const url = tenant ? `/api/customers/${customer._id}/status?tenantId=${tenant.id}` : `/api/customers/${customer._id}/status`;
      const res = await apiClient(url, {
        method: 'PUT',
        body: JSON.stringify({ chatStatus: status, tenantId: tenant?.id }),
      });
      onCustomerUpdated(res.customer);
    } catch (err: any) {
      setErrorNotice(err.message || 'Failed to update conversation status');
    }
  };

  const handleToggleOptOut = async () => {
    try {
      setErrorNotice(null);
      const url = tenant ? `/api/customers/${customer._id}?tenantId=${tenant.id}` : `/api/customers/${customer._id}`;
      const res = await apiClient(url, {
        method: 'PUT',
        body: JSON.stringify({ optOut: !customer.optOut, tenantId: tenant?.id }),
      });
      onCustomerUpdated(res.customer);
    } catch (err: any) {
      setErrorNotice(err.message || 'Failed to update opt-out state');
    }
  };

  return (
    <>
      {/* Mobile/Tablet Backdrop */}
      <div
        className="fixed inset-0 bg-black/[0.08] dark:bg-black/[0.2] z-40 xl:hidden transition-opacity"
        onClick={onClose}
      />

      <motion.aside
        initial={{ opacity: 0, x: 24 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ type: 'spring', stiffness: 440, damping: 38, mass: 0.85 }}
        className={`fixed xl:static inset-y-0 right-0 z-50 w-full sm:w-85 xl:w-80 flex flex-col h-full shrink-0 select-none ${
          isDark ? styles.inspectorGlassDark : styles.inspectorGlassLight
        }`}
      >
        {/* Drawer Header */}
        <div
          className={`h-[56px] px-4 flex items-center justify-between shrink-0 ${
            isDark ? styles.floatingHeaderDark : styles.floatingHeaderLight
          }`}
        >
          <span className="text-[13.5px] font-semibold text-slate-900 dark:text-white">
            {verticalProfile.contactNoun} Details
          </span>
          <button
            type="button"
            onClick={onClose}
            className={`w-7 h-7 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer ${
              isDark ? styles.specularPillDark : styles.specularPillLight
            }`}
            title="Close details"
            aria-label="Close details"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Inline Error Notice */}
        {errorNotice && (
          <div className="px-4 py-2 bg-rose-50 dark:bg-rose-950/40 border-b border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between">
            <span>{errorNotice}</span>
            <button type="button" onClick={() => setErrorNotice(null)} className="text-rose-500 hover:text-rose-700 font-semibold text-xs cursor-pointer">Dismiss</button>
          </div>
        )}

        {/* Drawer Body */}
        <div className={`flex-1 p-4 space-y-4 ${styles.scrollViewport}`}>
        {/* Profile Summary */}
        <div className="flex flex-col items-center text-center p-4 bg-black/[0.03] dark:bg-white/[0.05] rounded-2xl border border-slate-200/60 dark:border-white/10 relative">
          <div className="w-14 h-14 rounded-2xl bg-[#008069] text-white flex items-center justify-center text-lg font-semibold mb-2.5 shadow-sm">
            {(customer.name || customer.phone || 'C').charAt(0).toUpperCase()}
          </div>
          <h3 className="text-sm font-semibold text-slate-950 dark:text-white">{customer.name || customer.phone}</h3>
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            <Phone className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400" />
            <span className="tabular-nums font-medium">{customer.phone}</span>
          </div>
          {customer.whatsappName && (
            <div className="text-[11px] text-slate-400 mt-0.5">
              WhatsApp Verified: {customer.whatsappName}
            </div>
          )}
          <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#008069] dark:text-emerald-400">
            Verified WhatsApp Contact
          </span>
        </div>

        {/* CRM Intelligence & History */}
        <div className="p-3.5 rounded-2xl bg-white/70 dark:bg-white/[0.04] border border-slate-200/60 dark:border-white/10 space-y-2.5 text-xs">
          <div className="flex items-center justify-between border-b border-slate-200/60 dark:border-white/10 pb-2">
            <span className="text-xs font-semibold text-[#008069] dark:text-emerald-400 flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5" />
              <span>CRM Insights &amp; History</span>
            </span>
            <span className="text-[10.5px] font-medium text-slate-400 tabular-nums">ID {customer._id.slice(-6)}</span>
          </div>

          <div className="space-y-1.5 text-[11.5px]">
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-white/5">
              <span className="text-slate-500 dark:text-slate-400">{verticalProfile.ltvLabel}:</span>
              <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                {liveAnalytics?.ltvFormatted || customer.customFields?.budgetRange || '₹0.00'}
              </span>
            </div>

            {liveAnalytics && (
              <>
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-white/5">
                  <span className="text-slate-500 dark:text-slate-400">Appointments:</span>
                  <span className="font-medium text-slate-900 dark:text-white tabular-nums">
                    {liveAnalytics.appointments?.total ?? 0} total · {liveAnalytics.loyaltyAndProfile?.totalVisits ?? 0} visits · {liveAnalytics.appointments?.upcoming ?? 0} upcoming
                  </span>
                </div>

                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-white/5">
                  <span className="text-slate-500 dark:text-slate-400">Invoices &amp; Dues:</span>
                  <span className="font-medium text-slate-900 dark:text-white tabular-nums">
                    {liveAnalytics.billing?.paidCount ?? 0} paid (₹{Number(liveAnalytics.billing?.totalPaidAmount || 0).toLocaleString('en-IN')})
                    {Number(liveAnalytics.billing?.pendingDueAmount || 0) > 0
                      ? ` · ₹${Number(liveAnalytics.billing.pendingDueAmount).toLocaleString('en-IN')} due`
                      : ''}
                  </span>
                </div>

                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-white/5">
                  <span className="text-slate-500 dark:text-slate-400">Loyalty &amp; Tier:</span>
                  <span className="font-medium text-slate-900 dark:text-white tabular-nums">
                    {liveAnalytics.loyaltyAndProfile?.membershipTier || 'None'} · {liveAnalytics.loyaltyAndProfile?.loyaltyPoints ?? 0} pts
                    {Number(liveAnalytics.loyaltyAndProfile?.walletBalance || 0) > 0
                      ? ` · ₹${Number(liveAnalytics.loyaltyAndProfile.walletBalance).toLocaleString('en-IN')} wallet`
                      : ''}
                  </span>
                </div>

                {Array.isArray(liveAnalytics.loyaltyAndProfile?.activePackages) &&
                  liveAnalytics.loyaltyAndProfile.activePackages.length > 0 && (
                    <div className="flex justify-between gap-2 py-1 border-b border-slate-100 dark:border-white/5">
                      <span className="text-slate-500 dark:text-slate-400 shrink-0">Packages:</span>
                      <span className="font-medium text-[#008069] dark:text-emerald-400 text-right truncate max-w-[185px]">
                        {liveAnalytics.loyaltyAndProfile.activePackages.join(', ')}
                      </span>
                    </div>
                  )}
              </>
            )}

            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-white/5">
              <span className="text-slate-500 dark:text-slate-400">{verticalProfile.staffRoleLabel}:</span>
              <span className="font-semibold text-[#008069] dark:text-emerald-400">
                {liveAnalytics?.loyaltyAndProfile?.preferredStaff ||
                  customer.customFields?.assignedStaffName ||
                  (typeof customer.assignedTo === 'object' && customer.assignedTo?.name
                    ? customer.assignedTo.name
                    : '') ||
                  'Unassigned'}
              </span>
            </div>

            {customer.customFields?.interestedProject && (
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-white/5">
                <span className="text-slate-500 dark:text-slate-400">Interested Project:</span>
                <span className="font-medium text-slate-900 dark:text-white truncate max-w-[175px]">
                  {customer.customFields.interestedProject}
                </span>
              </div>
            )}

            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-white/5">
              <span className="text-slate-500 dark:text-slate-400">Source Channel:</span>
              <span className="font-medium text-slate-900 dark:text-white">
                {customer.customFields?.source || 'Click-to-WhatsApp Ads'}
              </span>
            </div>

            {customer.customFields?.batchName && (
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-white/5">
                <span className="text-slate-500 dark:text-slate-400">Client Batch:</span>
                <span className="font-medium text-slate-900 dark:text-white truncate max-w-[175px]">
                  {customer.customFields.batchName}
                </span>
              </div>
            )}

            <div className="flex justify-between py-1">
              <span className="text-slate-500 dark:text-slate-400">24h Care Window:</span>
              <span className="font-semibold text-[#008069] dark:text-emerald-400">
                Active (Free Text)
              </span>
            </div>
          </div>
        </div>

        {/* Calls & Transcript Summaries (Synced with Developer Clients) */}
        <div className="p-3.5 rounded-2xl bg-white/70 dark:bg-white/[0.04] border border-slate-200/60 dark:border-white/10 space-y-2.5 text-xs">
          <div className="flex items-center justify-between border-b border-slate-200/60 dark:border-white/10 pb-2">
            <span className="text-xs font-semibold text-slate-900 dark:text-white">
              Calls &amp; Summaries ({callHistory.length})
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCallModalState({ open: true, mode: 'twilio' })}
                className="px-2 py-1 rounded-lg bg-[#008069] text-white text-[10.5px] font-semibold hover:bg-[#00725c] cursor-pointer"
              >
                Twilio Call
              </button>
              <button
                type="button"
                onClick={() => setCallModalState({ open: true, mode: 'manual' })}
                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200 text-[10.5px] font-medium hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer"
              >
                Manual Log
              </button>
            </div>
          </div>

          {callHistory.length === 0 ? (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              No Twilio or manual calls logged yet.
            </p>
          ) : (
            <div className="space-y-2">
              {callHistory.slice(0, 5).map((call) => {
                const isExpanded = Boolean(expandedCallIds[call._id]);
                return (
                  <div
                    key={call._id}
                    className="p-2.5 rounded-xl bg-white/90 dark:bg-black/25 border border-slate-200/60 dark:border-white/10 space-y-1 text-[11px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {call.mode === 'twilio' ? 'Twilio' : 'Manual'} · {call.outcome || call.status}
                      </span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatCallDuration(call.durationSeconds)} · {formatShortDateTime(call.createdAt)}
                      </span>
                    </div>

                    {call.summary && (
                      <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                        {call.summary}
                      </p>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-[10px] text-slate-500 dark:text-slate-400">
                        {formatSentimentLabel(call.sentiment)}
                        {call.agentName ? ` · ${call.agentName}` : ''}
                      </span>
                      <div className="flex items-center gap-2">
                        {call.recordingUrl && (
                          <a
                            href={call.recordingUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[10px] font-medium text-[#008069] dark:text-emerald-400 hover:underline"
                          >
                            <Volume2 className="w-3 h-3" />
                            <span>Audio</span>
                          </a>
                        )}
                        {call.transcript && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedCallIds((prev) => ({
                                ...prev,
                                [call._id]: !prev[call._id]
                              }))
                            }
                            className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#008069] dark:text-emerald-400 hover:underline cursor-pointer"
                          >
                            {isExpanded ? (
                              <ChevronUp className="w-3 h-3" />
                            ) : (
                              <ChevronDown className="w-3 h-3" />
                            )}
                            <span>{isExpanded ? 'Hide Transcript' : 'Transcript'}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {isExpanded && call.transcript && (
                      <pre className="whitespace-pre-wrap font-sans text-[10.5px] leading-relaxed p-2 rounded-lg bg-slate-50 dark:bg-black/30 border border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-300 mt-1">
                        {call.transcript}
                      </pre>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* SLA & Status Notice */}
        {customer.slaBreached && (
          <div className="p-3 bg-rose-50/90 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl flex items-start gap-2 text-xs text-rose-800 dark:text-rose-200">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">SLA Target Breached</div>
              <div>Customer has been waiting without an agent reply.</div>
            </div>
          </div>
        )}

        {/* Lead Owner & Collaborators (Opt-in) */}
        {leadAssignmentEnabled && (
          <div className="p-3 bg-white/80 dark:bg-white/[0.04] rounded-2xl border border-slate-200/80 dark:border-white/10 space-y-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Lead Owner
              </label>
              <SalonSelect
                aria-label="Lead Owner"
                value={resolveAssigneeObject(customer.assignedTo, teamAgents)?.id || ''}
                onValueChange={(val) => onAssignAgent?.(val || null, customer.chatQueue)}
                className="w-full px-3 py-1.5 text-xs border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-white/5 text-slate-900 dark:text-white"
              >
                <option value="">Unassigned</option>
                {teamAgents.map((agent) => (
                  <option key={agent.id} value={agent.id}>
                    {agent.name}
                  </option>
                ))}
              </SalonSelect>
            </div>

            {teamAgents.length > 0 && (
              <div>
                <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                  Collaborators
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {teamAgents.map((agent) => {
                    const activeCollabIds = resolveCollaboratorIds(customer);
                    const isActive = activeCollabIds.includes(agent.id);
                    return (
                      <button
                        key={agent.id}
                        type="button"
                        onClick={() => {
                          const next = isActive
                            ? activeCollabIds.filter((id) => id !== agent.id)
                            : [...activeCollabIds, agent.id];
                          onUpdateCollaborators?.(next);
                        }}
                        className={`min-h-[28px] px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 border transition cursor-pointer whitespace-normal ${
                          isActive
                            ? 'bg-[#008069]/12 border-[#008069]/40 text-[#008069] dark:text-emerald-300'
                            : 'bg-slate-50 dark:bg-white/[0.04] border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/10'
                        }`}
                      >
                        <span className="text-[10px] font-bold opacity-80">
                          {getAgentInitials(agent.name, agent.avatarBadge)}
                        </span>
                        <span>{agent.name.split(' ')[0]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Conversation Status */}
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
            Conversation Status
          </label>
          <select
            value={currentStatus}
            onChange={(e) => handleStatusChange(e.target.value)}
            className="w-full px-3 py-1.5 text-xs border border-slate-200 dark:border-white/10 rounded-xl bg-white/80 dark:bg-white/5 text-slate-900 dark:text-white focus:outline-none focus:border-[#008069]"
          >
            <option value="open">Open (In Progress)</option>
            <option value="awaiting_reply">Awaiting Customer Reply</option>
            <option value="resolved">Resolved</option>
            <option value="expired">Expired</option>
          </select>
        </div>

        {/* Connected Quick Actions (Payments, Calling, CAPI) */}
        <div className="p-3 bg-[#008069]/[0.06] dark:bg-[#008069]/15 rounded-2xl border border-[#008069]/20 dark:border-emerald-500/25 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#008069] dark:text-emerald-400">
              Connected Fast Actions
            </span>
            {isQuickActionLoading && <RotateCcw className="w-3 h-3 text-[#008069] dark:text-emerald-400 animate-spin" />}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            <button
              type="button"
              onClick={handleSendPaymentLink}
              disabled={isQuickActionLoading}
              className={`p-2 rounded-xl text-center transition flex flex-col items-center gap-1 cursor-pointer disabled:opacity-50 ${
                isDark ? styles.specularPillDark : styles.specularPillLight
              }`}
              title="Generate & send Razorpay link on WhatsApp"
            >
              <CreditCard className="w-3.5 h-3.5 text-indigo-500" />
              <span className="text-[10px] font-semibold text-slate-900 dark:text-white">Pay Link</span>
            </button>

            <button
              type="button"
              onClick={handleWhatsAppCallInvite}
              disabled={isQuickActionLoading}
              className={`p-2 rounded-xl text-center transition flex flex-col items-center gap-1 cursor-pointer disabled:opacity-50 ${
                isDark ? styles.specularPillDark : styles.specularPillLight
              }`}
              title="Send WhatsApp Call Us Button"
            >
              <PhoneCall className="w-3.5 h-3.5 text-teal-500" />
              <span className="text-[10px] font-semibold text-slate-900 dark:text-white">Call Us</span>
            </button>

            <button
              type="button"
              onClick={handleSyncMetaCAPI}
              disabled={isQuickActionLoading}
              className={`p-2 rounded-xl text-center transition flex flex-col items-center gap-1 cursor-pointer disabled:opacity-50 ${
                isDark ? styles.specularPillDark : styles.specularPillLight
              }`}
              title="Send Qualified Lead milestone to Meta CAPI"
            >
              <Target className="w-3.5 h-3.5 text-sky-500" />
              <span className="text-[10px] font-semibold text-slate-900 dark:text-white">Meta CAPI</span>
            </button>

            <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={isQuickActionLoading}
                className={`p-2 rounded-xl text-center transition flex flex-col items-center gap-1 cursor-pointer disabled:opacity-50 ${
                  isDark ? styles.specularPillDark : styles.specularPillLight
                }`}
                title="Export Customer Database CSV"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400" />
                <span className="text-[10px] font-semibold text-slate-900 dark:text-white">Export</span>
              </button>
            </RoleGuard>
          </div>

          {quickPaymentNotice && (
            <div className="text-[11px] text-[#008069] dark:text-emerald-300 font-semibold text-center bg-white/90 dark:bg-black/40 p-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800">
              {quickPaymentNotice}
            </div>
          )}
        </div>

        {/* Contact Labels */}
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
            Contact Labels
          </label>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {(!customer.tags || customer.tags.length === 0) ? (
              <span className="text-xs text-slate-400">No labels assigned</span>
            ) : (
              customer.tags.map((rawTag, idx) => {
                const tag = typeof rawTag === 'string' ? rawTag : (rawTag as any)?.name || String(rawTag);
                return (
                  <span
                    key={`${tag}-${idx}`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-medium bg-black/[0.04] dark:bg-white/[0.08] text-slate-800 dark:text-slate-200 border border-slate-200/70 dark:border-white/10"
                  >
                    <span>{tag}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveTag(tag)}
                      className="hover:text-rose-500 transition cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                );
              })
            )}
          </div>
          <form onSubmit={handleAddTag} className="flex gap-1.5">
            <input
              type="text"
              placeholder="Add label (e.g. vip, follow-up)"
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
              className="flex-1 px-3 py-1.5 text-xs border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-white/5 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:border-[#008069]"
            />
            <button
              type="submit"
              className="px-3 py-1.5 bg-[#008069] text-white text-xs rounded-xl hover:bg-[#00725c] transition font-medium cursor-pointer"
            >
              Add
            </button>
          </form>
        </div>

        {/* Automations & Workflow Launcher */}
        <div className="pt-3 border-t border-slate-200/60 dark:border-white/10 space-y-2">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
            Automations
          </label>
          {availableWorkflows.length > 0 ? (
            <div className="flex gap-1.5">
              <select
                value={selectedWorkflowId}
                onChange={(e) => setSelectedWorkflowId(e.target.value)}
                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-white/5 text-slate-900 dark:text-white rounded-xl outline-none"
                aria-label="Choose workflow to run"
              >
                {availableWorkflows.map((wf) => (
                  <option key={wf._id} value={wf._id}>
                    {wf.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={isEnrollingWorkflow || !selectedWorkflowId}
                onClick={handleRunWorkflowForCustomer}
                className="px-2.5 py-1.5 bg-[#008069] text-white text-xs rounded-xl hover:bg-[#00725c] transition font-medium flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Play className="w-3 h-3" />
                <span>{isEnrollingWorkflow ? 'Running' : 'Run'}</span>
              </button>
            </div>
          ) : (
            <p className="text-xs text-slate-400">No saved workflows found</p>
          )}

          {customerRuns.length > 0 && (
            <div className="space-y-1.5 pt-1">
              {customerRuns.slice(0, 4).map((run) => (
                <div
                  key={run._id}
                  className="flex items-center justify-between gap-2 text-[11px] py-1 border-b border-slate-100 dark:border-white/5"
                >
                  <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                    {run.workflowName}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400 shrink-0 capitalize">
                    {run.status.replace('_', ' ')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Broadcast Campaigns History */}
        <div className="bg-white/70 dark:bg-white/[0.04] p-3.5 rounded-2xl border border-slate-200/60 dark:border-white/10 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
            <Megaphone className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400" />
            <span>Recent Broadcast Campaigns</span>
          </div>

          {campaignHistory.length === 0 ? (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              No broadcast campaigns dispatched to this contact yet.
            </p>
          ) : (
            <div className="space-y-1.5 pt-1">
              {campaignHistory.slice(0, 4).map((camp) => (
                <div
                  key={camp.id}
                  className="flex items-center justify-between gap-2 text-[11px] py-1 border-b border-slate-100 dark:border-white/5"
                >
                  <div className="truncate">
                    <div className="font-medium text-slate-900 dark:text-white truncate">
                      {camp.campaignName}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      Template: {camp.templateName}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="capitalize px-1.5 py-0.5 rounded text-[10px] bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                      {camp.status}
                    </span>
                    <div className="text-[9.5px] text-slate-400 mt-0.5 tabular-nums">
                      {camp.executedAt ? new Date(camp.executedAt).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }) : ''}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Opt-out Compliance */}
        <div className="pt-3 border-t border-slate-200/60 dark:border-white/10">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-slate-900 dark:text-white">WhatsApp Consent</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {customer.optOut ? 'Customer Opted Out (Do Not Disturb)' : 'Active Opt-in'}
              </div>
            </div>
            <button
              type="button"
              onClick={handleToggleOptOut}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer ${
                customer.optOut
                  ? 'border-emerald-500 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                  : 'border-rose-400 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30'
              }`}
            >
              {customer.optOut ? 'Enable Messages' : 'Opt Out'}
            </button>
          </div>
        </div>

        {/* Custom Fields */}
        {customer.customFields &&
          Object.entries(customer.customFields).filter(
            ([k]) =>
              ![
                'leadId',
                'vertical',
                'recordType',
                'lastCallSummary',
                'lastCallMode',
                'lastCallOutcome',
                'assignedStaffName',
                'budgetRange',
                'interestedProject',
                'source',
                'stage',
                'batchName'
              ].includes(k)
          ).length > 0 && (
          <div className="pt-3 border-t border-slate-200/60 dark:border-white/10">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Custom Attributes
            </label>
            <div className="space-y-1.5 text-xs">
              {Object.entries(customer.customFields)
                .filter(
                  ([k]) =>
                    ![
                      'leadId',
                      'vertical',
                      'recordType',
                      'lastCallSummary',
                      'lastCallMode',
                      'lastCallOutcome',
                      'assignedStaffName',
                      'budgetRange',
                      'interestedProject',
                      'source',
                      'stage',
                      'batchName'
                    ].includes(k)
                )
                .map(([key, val]) => (
                <div key={key} className="flex justify-between py-1 border-b border-slate-100 dark:border-white/5">
                  <span className="text-slate-500 dark:text-slate-400">{key}:</span>
                  <span className="font-medium text-slate-900 dark:text-white">{val}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </motion.aside>
    <CallWorkflowModal
      open={callModalState.open}
      initialMode={callModalState.mode}
      customerId={customer._id}
      leadId={customer.customFields?.leadId}
      phone={customer.phone}
      contactName={customer.name}
      project={customer.customFields?.interestedProject}
      agentName={customer.customFields?.assignedStaffName}
      onClose={() => setCallModalState((prev) => ({ ...prev, open: false }))}
      onCallSaved={() => {
        fetchCallHistory();
      }}
    />
  </>
);
};
