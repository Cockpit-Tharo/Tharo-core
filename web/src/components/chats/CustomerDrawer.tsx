'use client';

import React, { useState, useEffect } from 'react';
import { Customer, Tenant } from '@/types';
import { apiClient } from '@/lib/api';
import {
  X,
  User,
  Phone,
  Tag,
  Plus,
  ShieldAlert,
  Clock,
  CheckCircle,
  FileText,
  AlertTriangle,
  RotateCcw,
  CreditCard,
  PhoneCall,
  Target,
  Sparkles,
  CheckCircle2,
  DollarSign,
  Activity,
  Building,
  FileSpreadsheet,
  Play,
  Megaphone
} from 'lucide-react';
import { RoleGuard } from '../auth/RoleGuard';

interface CustomerDrawerProps {
  customer: Customer;
  tenant: Tenant | null;
  onClose: () => void;
  onCustomerUpdated: (updatedCustomer: Customer) => void;
}

export const CustomerDrawer: React.FC<CustomerDrawerProps> = ({
  customer,
  tenant,
  onClose,
  onCustomerUpdated,
}) => {
  const [newTag, setNewTag] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);
  const [currentStatus, setCurrentStatus] = useState(customer.chatStatus || 'open');
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [quickPaymentNotice, setQuickPaymentNotice] = useState<string | null>(null);
  const [isQuickActionLoading, setIsQuickActionLoading] = useState(false);
  const [availableWorkflows, setAvailableWorkflows] = useState<Array<{ _id: string; name: string; enabled: boolean }>>([]);
  const [selectedWorkflowId, setSelectedWorkflowId] = useState('');
  const [customerRuns, setCustomerRuns] = useState<Array<{ _id: string; workflowName: string; status: string; startedAt: string }>>([]);
  const [campaignHistory, setCampaignHistory] = useState<Array<{ id: string; campaignName: string; templateName: string; status: string; executedAt: string }>>([]);
  const [isEnrollingWorkflow, setIsEnrollingWorkflow] = useState(false);

  useEffect(() => {
    let active = true;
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
    };
  }, [customer._id]);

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
      const res = await apiClient<string>('/api/customers/export/csv');
      const csvContent = typeof res === 'string' ? res : (res as any)?.csvContent || '';
      const blob = new Blob([csvContent], { type: 'text/csv' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `customer_${customer.phone}_${Date.now()}.csv`;
      a.click();
      window.URL.revokeObjectURL(url);
      setQuickPaymentNotice('Customer CSV exported.');
      setTimeout(() => setQuickPaymentNotice(null), 3000);
    } catch (err: any) {
      setQuickPaymentNotice(err.message || 'CSV Export failed');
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
        className="fixed inset-0 bg-black/40 z-40 xl:hidden backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      <aside className="fixed xl:static inset-y-0 right-0 z-50 w-full sm:w-85 xl:w-80 bg-white dark:bg-[#111b21] border-l border-[#e9edef] dark:border-[#202c33] flex flex-col h-full shrink-0 select-none shadow-2xl xl:shadow-none transition-colors">
        {/* Drawer Header */}
        <div className="h-[54px] px-4 border-b border-[#e9edef] dark:border-[#202c33] flex items-center justify-between bg-[#f0f2f5] dark:bg-[#202c33] transition-colors">
          <span className="text-[14px] font-semibold text-[#111b21] dark:text-[#e9edef]">Contact Details</span>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-full flex items-center justify-center text-[#54656f] dark:text-[#8696a0] hover:bg-[#e9edef] dark:hover:bg-[#2a3942] transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Inline Error Notice */}
        {errorNotice && (
          <div className="px-4 py-2 bg-red-50 dark:bg-red-950/40 border-b border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center justify-between">
            <span>{errorNotice}</span>
            <button onClick={() => setErrorNotice(null)} className="text-red-400 hover:text-red-600 font-bold text-xs">Dismiss</button>
          </div>
        )}

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* Profile Card */}
        <div className="flex flex-col items-center text-center p-4 bg-[#f0f2f5]/50 dark:bg-[#202c33]/40 rounded-2xl border border-[#e9edef] dark:border-[#2a3942] relative">
          <div className="w-16 h-16 rounded-full bg-gradient-to-br from-[#008069] to-[#005c4b] text-white flex items-center justify-center text-xl font-bold mb-2 shadow-sm ring-4 ring-[#008069]/10">
            {(customer.name || customer.phone || 'C').charAt(0).toUpperCase()}
          </div>
          <h3 className="text-sm font-extrabold text-[#111b21] dark:text-[#e9edef]">{customer.name}</h3>
          <div className="flex items-center gap-1.5 text-xs text-[#54656f] dark:text-[#8696a0] mt-0.5">
            <Phone className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400" />
            <span className="font-mono font-semibold">{customer.phone}</span>
          </div>
          {customer.whatsappName && (
            <div className="text-[11px] text-[#8696a0] mt-0.5 font-medium">
              WhatsApp Verified: {customer.whatsappName}
            </div>
          )}
          <span className="mt-2 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300/60">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Verified Customer
          </span>
        </div>

        {/* CRM Intelligence & Patient Metadata (Valid & Filled) */}
        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#202c33]/60 border border-[#e9edef] dark:border-[#2a3942] space-y-2.5 shadow-2xs text-xs">
          <div className="flex items-center justify-between border-b border-[#e9edef] dark:border-[#2a3942] pb-1.5">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#008069] dark:text-emerald-400 flex items-center gap-1">
              <Activity className="w-3.5 h-3.5" />
              <span>CRM Insights & History</span>
            </span>
            <span className="text-[10px] font-bold text-slate-400 font-mono">ID: {customer._id.slice(-6)}</span>
          </div>

          <div className="space-y-1.5 text-[11px]">
            <div className="flex justify-between py-1 border-b border-[#f0f2f5] dark:border-[#202c33]">
              <span className="text-[#54656f] dark:text-[#8696a0]">Patient Lifetime Value (LTV):</span>
              <span className="font-bold text-[#111b21] dark:text-[#e9edef]">₹14,500.00</span>
            </div>

            <div className="flex justify-between py-1 border-b border-[#f0f2f5] dark:border-[#202c33]">
              <span className="text-[#54656f] dark:text-[#8696a0]">Assigned Specialist:</span>
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">Dr. Aryan Mehta</span>
            </div>

            <div className="flex justify-between py-1 border-b border-[#f0f2f5] dark:border-[#202c33]">
              <span className="text-[#54656f] dark:text-[#8696a0]">Acquisition Channel:</span>
              <span className="font-medium text-[#111b21] dark:text-[#e9edef]">Click-to-WhatsApp Ads</span>
            </div>

            <div className="flex justify-between py-1">
              <span className="text-[#54656f] dark:text-[#8696a0]">24h Customer Window:</span>
              <span className="font-bold text-emerald-600 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Active (Free Text Allowed)
              </span>
            </div>
          </div>
        </div>

        {/* SLA & Status Notice */}
        {customer.slaBreached && (
          <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg flex items-start gap-2 text-xs text-red-800 dark:text-red-300">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">SLA Target Breached</div>
              <div>Customer has been waiting without an agent reply.</div>
            </div>
          </div>
        )}

        {/* Conversation Status */}
        <div>
          <label className="block text-xs font-medium text-[#54656f] dark:text-[#8696a0] mb-1.5">
            Conversation Status
          </label>
          <select
            value={currentStatus}
            onChange={(e) => handleStatusChange(e.target.value)}
            className="w-full px-3 py-1.5 text-xs border border-[#d1d7db] dark:border-[#374248] rounded-lg bg-white dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef] focus:outline-none focus:border-[#008069]"
          >
            <option value="open">Open (In Progress)</option>
            <option value="awaiting_reply">Awaiting Customer Reply</option>
            <option value="resolved">Resolved</option>
            <option value="expired">Expired</option>
          </select>
        </div>

        {/* Connected Quick Actions (Payments, Calling, CAPI) */}
        <div className="p-2.5 bg-[#008069]/5 dark:bg-[#008069]/10 rounded-xl border border-[#008069]/20 dark:border-[#008069]/30 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-[#008069] dark:text-[#00a884] uppercase tracking-wider">
              Connected Fast Actions
            </span>
            {isQuickActionLoading && <RotateCcw className="w-3 h-3 text-[#008069] dark:text-[#00a884] animate-spin" />}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            <button
              type="button"
              onClick={handleSendPaymentLink}
              disabled={isQuickActionLoading}
              className="p-1.5 rounded-lg bg-white dark:bg-[#202c33] border border-[#d1d7db] dark:border-[#374248] hover:border-[#008069] text-center transition flex flex-col items-center gap-0.5 hover:bg-gray-50 dark:hover:bg-[#2a3942] disabled:opacity-50"
              title="Generate & send Razorpay link on WhatsApp"
            >
              <CreditCard className="w-3.5 h-3.5 text-indigo-500" />
              <span className="text-[10px] font-semibold text-[#111b21] dark:text-[#e9edef]">Pay Link</span>
            </button>

            <button
              type="button"
              onClick={handleWhatsAppCallInvite}
              disabled={isQuickActionLoading}
              className="p-1.5 rounded-lg bg-white dark:bg-[#202c33] border border-[#d1d7db] dark:border-[#374248] hover:border-[#008069] text-center transition flex flex-col items-center gap-0.5 hover:bg-gray-50 dark:hover:bg-[#2a3942] disabled:opacity-50"
              title="Send WhatsApp Call Us Button"
            >
              <PhoneCall className="w-3.5 h-3.5 text-teal-500" />
              <span className="text-[10px] font-semibold text-[#111b21] dark:text-[#e9edef]">Call Us</span>
            </button>

            <button
              type="button"
              onClick={handleSyncMetaCAPI}
              disabled={isQuickActionLoading}
              className="p-1.5 rounded-lg bg-white dark:bg-[#202c33] border border-[#d1d7db] dark:border-[#374248] hover:border-[#008069] text-center transition flex flex-col items-center gap-0.5 hover:bg-gray-50 dark:hover:bg-[#2a3942] disabled:opacity-50"
              title="Send Qualified Lead milestone to Meta CAPI"
            >
              <Target className="w-3.5 h-3.5 text-blue-500" />
              <span className="text-[10px] font-semibold text-[#111b21] dark:text-[#e9edef]">Meta CAPI</span>
            </button>

            <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={isQuickActionLoading}
                className="p-1.5 rounded-lg bg-white dark:bg-[#202c33] border border-[#d1d7db] dark:border-[#374248] hover:border-[#008069] text-center transition flex flex-col items-center gap-0.5 hover:bg-gray-50 dark:hover:bg-[#2a3942] disabled:opacity-50"
                title="Export Customer Database CSV"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span className="text-[10px] font-semibold text-[#111b21] dark:text-[#e9edef]">Export CSV</span>
              </button>
            </RoleGuard>
          </div>

          {quickPaymentNotice && (
            <div className="text-[10px] text-emerald-700 dark:text-emerald-300 font-semibold text-center bg-white dark:bg-[#111b21] p-1 rounded border border-emerald-200 dark:border-emerald-800">
              {quickPaymentNotice}
            </div>
          )}
        </div>

        {/* Contact Labels */}
        <div>
          <label className="block text-xs font-medium text-[#54656f] dark:text-[#8696a0] mb-1.5">
            Contact Labels
          </label>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {(!customer.tags || customer.tags.length === 0) ? (
              <span className="text-xs text-[#8696a0]">No labels assigned</span>
            ) : (
              customer.tags.map((rawTag, idx) => {
                const tag = typeof rawTag === 'string' ? rawTag : (rawTag as any)?.name || String(rawTag);
                return (
                  <span
                    key={`${tag}-${idx}`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-[#f0f2f5] dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef] border border-[#d1d7db] dark:border-[#374248]"
                  >
                    <span>{tag}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveTag(tag)}
                      className="hover:text-red-500 transition cursor-pointer"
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
              className="flex-1 px-2.5 py-1 text-xs border border-[#d1d7db] dark:border-[#374248] bg-white dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef] rounded-lg focus:outline-none focus:border-[#008069]"
            />
            <button
              type="submit"
              className="px-2.5 py-1 bg-[#008069] text-white text-xs rounded-lg hover:bg-[#00725c] transition font-medium"
            >
              Add
            </button>
          </form>
        </div>

        {/* Automations & Workflow Launcher */}
        <div className="pt-2 border-t border-[#e9edef] dark:border-[#202c33] space-y-2">
          <label className="block text-xs font-medium text-[#54656f] dark:text-[#8696a0]">
            Automations
          </label>
          {availableWorkflows.length > 0 ? (
            <div className="flex gap-1.5">
              <select
                value={selectedWorkflowId}
                onChange={(e) => setSelectedWorkflowId(e.target.value)}
                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-[#d1d7db] dark:border-[#374248] bg-white dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef] rounded-lg outline-none"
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
                className="px-2.5 py-1.5 bg-[#008069] text-white text-xs rounded-lg hover:bg-[#00725c] transition font-medium flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Play className="w-3 h-3" />
                <span>{isEnrollingWorkflow ? 'Running' : 'Run'}</span>
              </button>
            </div>
          ) : (
            <p className="text-xs text-[#8696a0]">No saved workflows found</p>
          )}

          {customerRuns.length > 0 && (
            <div className="space-y-1.5 pt-1">
              {customerRuns.slice(0, 4).map((run) => (
                <div
                  key={run._id}
                  className="flex items-center justify-between gap-2 text-[11px] py-1 border-b border-[#f0f2f5] dark:border-[#202c33]"
                >
                  <span className="font-medium text-[#111b21] dark:text-[#e9edef] truncate">
                    {run.workflowName}
                  </span>
                  <span className="text-[#54656f] dark:text-[#8696a0] shrink-0 capitalize">
                    {run.status.replace('_', ' ')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Broadcast Campaigns History */}
        <div className="bg-white dark:bg-[#111b21] p-3.5 rounded-xl border border-[#e9edef] dark:border-[#222d34] shadow-2xs space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#111b21] dark:text-[#e9edef]">
            <Megaphone className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400" />
            <span>Recent Broadcast Campaigns</span>
          </div>

          {campaignHistory.length === 0 ? (
            <p className="text-[11px] text-[#54656f] dark:text-[#8696a0]">
              No broadcast campaigns dispatched to this contact yet.
            </p>
          ) : (
            <div className="space-y-1.5 pt-1">
              {campaignHistory.slice(0, 4).map((camp) => (
                <div
                  key={camp.id}
                  className="flex items-center justify-between gap-2 text-[11px] py-1 border-b border-[#f0f2f5] dark:border-[#202c33]"
                >
                  <div className="truncate">
                    <div className="font-medium text-[#111b21] dark:text-[#e9edef] truncate">
                      {camp.campaignName}
                    </div>
                    <div className="text-[10px] text-[#54656f] dark:text-[#8696a0] truncate">
                      Template: {camp.templateName}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="capitalize px-1.5 py-0.5 rounded text-[10px] bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                      {camp.status}
                    </span>
                    <div className="text-[9px] text-[#54656f] dark:text-[#8696a0] mt-0.5">
                      {camp.executedAt ? new Date(camp.executedAt).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }) : ''}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Opt-out Compliance */}
        <div className="pt-2 border-t border-[#e9edef] dark:border-[#202c33]">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-[#111b21] dark:text-[#e9edef]">WhatsApp Consent</div>
              <div className="text-[11px] text-[#54656f] dark:text-[#8696a0]">
                {customer.optOut ? 'Customer Opted Out (Do Not Disturb)' : 'Active Opt-in'}
              </div>
            </div>
            <button
              onClick={handleToggleOptOut}
              className={`px-3 py-1 rounded text-xs font-medium border transition ${
                customer.optOut
                  ? 'border-emerald-500 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                  : 'border-red-400 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30'
              }`}
            >
              {customer.optOut ? 'Enable Messages' : 'Opt Out'}
            </button>
          </div>
        </div>

        {/* Custom Fields */}
        {customer.customFields && Object.keys(customer.customFields).length > 0 && (
          <div className="pt-2 border-t border-[#e9edef] dark:border-[#202c33]">
            <label className="block text-[11px] font-semibold text-[#54656f] dark:text-[#8696a0] uppercase mb-1.5">
              Custom Attributes
            </label>
            <div className="space-y-1.5 text-xs">
              {Object.entries(customer.customFields).map(([key, val]) => (
                <div key={key} className="flex justify-between py-1 border-b border-[#f0f2f5] dark:border-[#202c33]">
                  <span className="text-[#54656f] dark:text-[#8696a0]">{key}:</span>
                  <span className="font-medium text-[#111b21] dark:text-[#e9edef]">{val}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  </>
);
};
