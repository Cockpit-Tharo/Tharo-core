'use client';

import React, { useState } from 'react';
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
  RotateCcw
} from 'lucide-react';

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
  const [currentLeadStage, setCurrentLeadStage] = useState(customer.leadStage || 'new');
  const [currentStatus, setCurrentStatus] = useState(customer.chatStatus || 'open');
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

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
      onCustomerUpdated(res.customer);
    } catch (err: any) {
      setErrorNotice(err.message || 'Failed to add tag');
    }
  };

  const handleRemoveTag = async (tagToRemove: string) => {
    try {
      setErrorNotice(null);
      const url = tenant
        ? `/api/customers/${customer._id}/tags/${encodeURIComponent(tagToRemove)}?tenantId=${tenant.id}`
        : `/api/customers/${customer._id}/tags/${encodeURIComponent(tagToRemove)}`;
      const res = await apiClient(url, { method: 'DELETE' });
      onCustomerUpdated(res.customer);
    } catch (err: any) {
      setErrorNotice(err.message || 'Failed to remove tag');
    }
  };

  const handleLeadStageChange = async (stage: string) => {
    setCurrentLeadStage(stage);
    try {
      setErrorNotice(null);
      const url = tenant ? `/api/customers/${customer._id}?tenantId=${tenant.id}` : `/api/customers/${customer._id}`;
      const res = await apiClient(url, {
        method: 'PUT',
        body: JSON.stringify({ leadStage: stage, tenantId: tenant?.id }),
      });
      onCustomerUpdated(res.customer);
    } catch (err: any) {
      setErrorNotice(err.message || 'Failed to update lead stage');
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

      <aside className="fixed xl:static inset-y-0 right-0 z-50 w-full sm:w-85 xl:w-80 bg-white border-l border-[#e9edef] flex flex-col h-full shrink-0 select-none shadow-2xl xl:shadow-none">
        {/* Drawer Header */}
        <div className="h-[54px] px-4 border-b border-[#e9edef] flex items-center justify-between bg-[#f0f2f5]">
          <span className="text-[14px] font-semibold text-[#111b21]">Contact Details</span>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-full flex items-center justify-center text-[#54656f] hover:bg-[#e9edef] transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Inline Error Notice */}
        {errorNotice && (
          <div className="px-4 py-2 bg-red-50 border-b border-red-200 text-xs text-red-700 flex items-center justify-between">
            <span>{errorNotice}</span>
            <button onClick={() => setErrorNotice(null)} className="text-red-400 hover:text-red-600 font-bold text-xs">Dismiss</button>
          </div>
        )}

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* Profile Card */}
        <div className="flex flex-col items-center text-center p-4 bg-[#f0f2f5]/50 rounded-xl border border-[#e9edef]">
          <div className="w-16 h-16 rounded-full bg-[#008069] text-white flex items-center justify-center text-xl font-bold mb-2 shadow-sm">
            {(customer.name || customer.phone || 'C').charAt(0).toUpperCase()}
          </div>
          <h3 className="text-sm font-bold text-[#111b21]">{customer.name}</h3>
          <div className="flex items-center gap-1 text-xs text-[#54656f] mt-0.5">
            <Phone className="w-3 h-3 text-[#8696a0]" />
            <span className="font-mono">{customer.phone}</span>
          </div>
          {customer.whatsappName && (
            <div className="text-[11px] text-[#8696a0] mt-0.5">
              WhatsApp Profile: {customer.whatsappName}
            </div>
          )}
        </div>

        {/* SLA & Status Notice */}
        {customer.slaBreached && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2 text-xs text-red-800">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">SLA Target Breached</div>
              <div>Customer has been waiting without an agent reply.</div>
            </div>
          </div>
        )}

        {/* Conversation Status */}
        <div>
          <label className="block text-[11px] font-semibold text-[#54656f] uppercase mb-1.5">
            Conversation Status
          </label>
          <select
            value={currentStatus}
            onChange={(e) => handleStatusChange(e.target.value)}
            className="w-full px-3 py-1.5 text-xs border border-[#d1d7db] rounded-lg bg-white focus:outline-none focus:border-[#008069]"
          >
            <option value="open">Open (In Progress)</option>
            <option value="awaiting_reply">Awaiting Customer Reply</option>
            <option value="resolved">Resolved</option>
            <option value="expired">Expired</option>
          </select>
        </div>

        {/* Lead Stage */}
        <div>
          <label className="block text-[11px] font-semibold text-[#54656f] uppercase mb-1.5">
            Sales & Lead Stage
          </label>
          <select
            value={currentLeadStage}
            onChange={(e) => handleLeadStageChange(e.target.value)}
            className="w-full px-3 py-1.5 text-xs border border-[#d1d7db] rounded-lg bg-white focus:outline-none focus:border-[#008069]"
          >
            <option value="new">New Inquiry</option>
            <option value="contacted">Contacted</option>
            <option value="qualified">Qualified</option>
            <option value="proposal">Proposal Sent</option>
            <option value="won">Won / Closed</option>
            <option value="lost">Lost</option>
          </select>
        </div>

        {/* Tags Studio */}
        <div>
          <label className="block text-[11px] font-semibold text-[#54656f] uppercase mb-1.5">
            Customer Tags
          </label>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {(!customer.tags || customer.tags.length === 0) ? (
              <span className="text-xs text-[#8696a0] italic">No tags assigned</span>
            ) : (
              customer.tags.map((rawTag, idx) => {
                const tag = typeof rawTag === 'string' ? rawTag : (rawTag as any)?.name || String(rawTag);
                return (
                  <span
                    key={`${tag}-${idx}`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#e9edef] text-[#111b21] border border-[#d1d7db]"
                  >
                    <span>{tag}</span>
                    <button
                      onClick={() => handleRemoveTag(tag)}
                      className="hover:text-red-500 transition"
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
              placeholder="Add tag (e.g. VIP, root-canal)..."
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
              className="flex-1 px-2.5 py-1 text-xs border border-[#d1d7db] rounded-lg focus:outline-none focus:border-[#008069]"
            />
            <button
              type="submit"
              className="px-2.5 py-1 bg-[#008069] text-white text-xs rounded-lg hover:bg-[#00725c] transition font-medium"
            >
              Add
            </button>
          </form>
        </div>

        {/* Opt-out Compliance */}
        <div className="pt-2 border-t border-[#e9edef]">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-[#111b21]">WhatsApp Consent</div>
              <div className="text-[11px] text-[#54656f]">
                {customer.optOut ? 'Customer Opted Out (Do Not Disturb)' : 'Active Opt-in'}
              </div>
            </div>
            <button
              onClick={handleToggleOptOut}
              className={`px-3 py-1 rounded text-xs font-medium border transition ${
                customer.optOut
                  ? 'border-emerald-500 text-emerald-700 hover:bg-emerald-50'
                  : 'border-red-400 text-red-600 hover:bg-red-50'
              }`}
            >
              {customer.optOut ? 'Enable Messages' : 'Opt Out'}
            </button>
          </div>
        </div>

        {/* Custom Fields */}
        {customer.customFields && Object.keys(customer.customFields).length > 0 && (
          <div className="pt-2 border-t border-[#e9edef]">
            <label className="block text-[11px] font-semibold text-[#54656f] uppercase mb-1.5">
              Custom Attributes
            </label>
            <div className="space-y-1.5 text-xs">
              {Object.entries(customer.customFields).map(([key, val]) => (
                <div key={key} className="flex justify-between py-1 border-b border-[#f0f2f5]">
                  <span className="text-[#54656f]">{key}:</span>
                  <span className="font-medium text-[#111b21]">{val}</span>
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
