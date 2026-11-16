'use client';

import React, { useState } from 'react';
import { 
  ShieldCheck, 
  AlertCircle, 
  Clock, 
  CheckCircle2, 
  XCircle, 
  FileText, 
  Search, 
  Plus, 
  Calendar,
  Building2,
  DollarSign,
  ArrowRight,
  Filter,
  X,
  Trash2,
  RefreshCw
} from 'lucide-react';
import { apiClient } from '@/lib/api';

export interface ClaimRecord {
  invoiceId: string;
  invoiceNumber: string;
  patientName: string;
  patientPhone: string;
  date: string | Date;
  grandTotal: number;
  tpaName: string;
  policyNumber: string;
  claimAmount: number;
  patientCoPay: number;
  status: 'submitted' | 'approved' | 'settled' | 'rejected';
  claimReferenceNumber?: string;
  settledAt?: string | Date;
  daysAging: number;
  isOverdue: boolean;
}

interface InsuranceClaimTrackerProps {
  claims: ClaimRecord[];
  onUpdateStatus: (invoiceId: string, status: 'submitted' | 'approved' | 'settled' | 'rejected', refNo?: string) => Promise<void> | void;
  onRefresh?: () => void;
}

export const InsuranceClaimTracker: React.FC<InsuranceClaimTrackerProps> = ({
  claims,
  onUpdateStatus,
  onRefresh
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'submitted' | 'approved' | 'settled' | 'rejected'>('all');
  const [tpaFilter, setTpaFilter] = useState<string>('all');
  const [selectedClaim, setSelectedClaim] = useState<ClaimRecord | null>(null);
  const [actionRefNo, setActionRefNo] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);

  // Unique TPAs for filter
  const uniqueTpas = Array.from(new Set(claims.map(c => c.tpaName).filter(Boolean)));

  // Batch Multi-Select & Delete State
  const [selectedClaimInvoiceIds, setSelectedClaimInvoiceIds] = useState<string[]>([]);
  const [isBatchDeleteModalOpen, setIsBatchDeleteModalOpen] = useState(false);
  const [isSubmittingBatchDelete, setIsSubmittingBatchDelete] = useState(false);

  // Filtered claims
  const filteredClaims = claims.filter(c => {
    const matchesSearch = 
      c.patientName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.tpaName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.invoiceNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.policyNumber.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === 'all' || c.status === statusFilter;
    const matchesTpa = tpaFilter === 'all' || c.tpaName === tpaFilter;
    return matchesSearch && matchesStatus && matchesTpa;
  });

  const toggleSelectClaim = (id: string) => {
    setSelectedClaimInvoiceIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const isAllClaimsSelected = filteredClaims.length > 0 && filteredClaims.every(c => selectedClaimInvoiceIds.includes(c.invoiceId));
  const isSomeClaimsSelected = selectedClaimInvoiceIds.length > 0 && !isAllClaimsSelected;

  const toggleSelectAllClaims = () => {
    const allIds = filteredClaims.map(c => c.invoiceId);
    if (isAllClaimsSelected) {
      setSelectedClaimInvoiceIds(prev => prev.filter(id => !allIds.includes(id)));
    } else {
      setSelectedClaimInvoiceIds(prev => Array.from(new Set([...prev, ...allIds])));
    }
  };

  const handleDeleteSingleClaim = async (claim: ClaimRecord) => {
    if (!claim.invoiceId) return;
    if (!confirm(`Delete claim for ${claim.patientName} (${claim.invoiceNumber})?`)) return;
    try {
      await apiClient(`/api/dental/invoices/${claim.invoiceId}`, { method: 'DELETE' });
      setSelectedClaimInvoiceIds(prev => prev.filter(id => id !== claim.invoiceId));
      onRefresh?.();
    } catch (err: any) {
      alert(`Could not delete claim: ${err.message || 'Error'}`);
    }
  };

  const handleBatchDeleteClaims = async () => {
    if (selectedClaimInvoiceIds.length === 0) return;
    setIsSubmittingBatchDelete(true);
    try {
      await apiClient('/api/dental/invoices/batch-delete', {
        method: 'POST',
        body: JSON.stringify({ ids: selectedClaimInvoiceIds })
      });
      setSelectedClaimInvoiceIds([]);
      setIsBatchDeleteModalOpen(false);
      onRefresh?.();
    } catch (err: any) {
      alert(`Could not delete claims: ${err.message || 'Error'}`);
    } finally {
      setIsSubmittingBatchDelete(false);
    }
  };

  // Analytics totals
  const totalClaimAmount = claims.reduce((sum, c) => sum + c.claimAmount, 0);
  const settledAmount = claims.filter(c => c.status === 'settled').reduce((sum, c) => sum + c.claimAmount, 0);
  const pendingAmount = totalClaimAmount - settledAmount;
  const overdueCount = claims.filter(c => c.isOverdue).length;

  const getStatusBadge = (status: ClaimRecord['status'], isOverdue: boolean) => {
    switch (status) {
      case 'settled':
        return (
          <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" />
            <span>Settled</span>
          </span>
        );
      case 'approved':
        return (
          <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" />
            <span>Pre-Auth Approved</span>
          </span>
        );
      case 'rejected':
        return (
          <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 flex items-center gap-1">
            <XCircle className="w-3 h-3" />
            <span>Rejected by TPA</span>
          </span>
        );
      case 'submitted':
      default:
        return (
          <span className={`px-2 py-0.5 rounded-md text-xs font-medium flex items-center gap-1 ${
            isOverdue 
              ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300' 
              : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
          }`}>
            <Clock className="w-3 h-3" />
            <span>{isOverdue ? 'Overdue' : 'Claim Submitted'}</span>
          </span>
        );
    }
  };

  const handleUpdate = async (status: ClaimRecord['status']) => {
    if (!selectedClaim) return;
    setIsUpdating(true);
    try {
      await onUpdateStatus(selectedClaim.invoiceId, status, actionRefNo || selectedClaim.claimReferenceNumber);
      setSelectedClaim(null);
      setActionRefNo('');
      if (onRefresh) onRefresh();
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="space-y-4 h-full flex flex-col">
      {/* 4 Summary Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Claims Filed</div>
          <div className="text-xl font-bold text-slate-900 dark:text-white mt-1 font-mono">
            ₹{totalClaimAmount.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">{claims.length} claims on file</div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs">
          <div className="text-xs font-medium text-emerald-600 dark:text-emerald-400">Settled and Reconciled</div>
          <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 font-mono">
            ₹{settledAmount.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-0.5">Direct to clinic bank</div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs">
          <div className="text-xs font-medium text-amber-600 dark:text-amber-400">Receivables in Flight</div>
          <div className="text-xl font-bold text-amber-600 dark:text-amber-400 mt-1 font-mono">
            ₹{pendingAmount.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-amber-600 dark:text-amber-400 mt-0.5">Awaiting TPA dispatch</div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs">
          <div className="text-xs font-medium text-rose-600 dark:text-rose-400">Overdue Claims (&gt;30 Days)</div>
          <div className="text-xl font-bold text-rose-600 dark:text-rose-400 mt-1 font-mono">
            {overdueCount} Nos
          </div>
          <div className="text-[11px] text-rose-500 mt-0.5">Requires TPA escalation</div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search by patient, TPA (Star Health, MediBuddy) or policy number..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 focus:outline-none focus:border-teal-500"
            />
          </div>

          {uniqueTpas.length > 0 && (
            <select
              value={tpaFilter}
              onChange={e => setTpaFilter(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 focus:outline-none cursor-pointer"
            >
              <option value="all">All Insurers / TPAs</option>
              {uniqueTpas.map(tpa => (
                <option key={tpa} value={tpa}>{tpa}</option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900 p-1 rounded-xl">
          {(['all', 'submitted', 'approved', 'settled', 'rejected'] as const).map(tab => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize transition cursor-pointer ${
                statusFilter === tab 
                  ? 'bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-300 shadow-2xs' 
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Batch Selection Action Bar */}
      {selectedClaimInvoiceIds.length > 0 && (
        <div className="p-3 bg-slate-900 dark:bg-slate-800 text-white rounded-2xl shadow-lg border border-slate-800 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 animate-in fade-in slide-in-from-top-1">
          <div className="flex items-center gap-3">
            <span className="px-2.5 py-1 rounded-lg bg-teal-500/20 text-teal-300 font-bold text-xs">
              {selectedClaimInvoiceIds.length} Selected
            </span>
            <span className="text-xs text-slate-300 hidden sm:inline">
              {selectedClaimInvoiceIds.length} of {filteredClaims.length} claims selected
            </span>
            <button
              type="button"
              onClick={toggleSelectAllClaims}
              className="text-xs font-bold text-teal-400 hover:text-teal-300 underline cursor-pointer"
            >
              {isAllClaimsSelected ? 'Deselect All' : `Select All (${filteredClaims.length})`}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedClaimInvoiceIds([])}
              className="px-3 py-1.5 rounded-xl border border-slate-700 hover:bg-slate-800 text-xs text-slate-300 font-medium transition cursor-pointer"
            >
              Clear Selection
            </button>
            <button
              type="button"
              onClick={() => setIsBatchDeleteModalOpen(true)}
              className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Selected ({selectedClaimInvoiceIds.length})</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Claims Table */}
      <div className="flex-1 bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden flex flex-col">
        <div className="overflow-x-auto flex-1">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-900/80 text-xs font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800">
                <th className="py-3 pl-4 pr-1 w-10">
                  <input
                    type="checkbox"
                    checked={isAllClaimsSelected}
                    ref={el => {
                      if (el) el.indeterminate = isSomeClaimsSelected;
                    }}
                    onChange={toggleSelectAllClaims}
                    className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-teal-600 focus:ring-teal-500 cursor-pointer"
                    title={isAllClaimsSelected ? 'Deselect all' : 'Select all'}
                  />
                </th>
                <th className="py-3 px-3 font-semibold">Invoice Number</th>
                <th className="py-3 px-3 font-semibold">Patient Details</th>
                <th className="py-3 px-3 font-semibold">Insurer / TPA</th>
                <th className="py-3 px-3 text-right font-semibold">Procedure Total</th>
                <th className="py-3 px-3 text-right font-semibold">Patient Co-Pay</th>
                <th className="py-3 px-3 text-right font-semibold">Claim Amount</th>
                <th className="py-3 px-3 font-semibold">Status and Aging</th>
                <th className="py-3 px-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredClaims.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400 text-xs">
                    No insurance or corporate claims matching filter.
                  </td>
                </tr>
              ) : (
                filteredClaims.map((claim) => {
                  const isSelected = selectedClaimInvoiceIds.includes(claim.invoiceId);
                  return (
                    <tr
                      key={claim.invoiceId}
                      className={`transition ${
                        isSelected
                          ? 'bg-teal-50/60 dark:bg-teal-950/30'
                          : 'hover:bg-slate-50/60 dark:hover:bg-slate-900/40'
                      }`}
                    >
                      <td className="py-3 pl-4 pr-1 w-10" onClick={e => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectClaim(claim.invoiceId)}
                          className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-teal-600 focus:ring-teal-500 cursor-pointer"
                        />
                      </td>
                      <td className="py-3 px-3 font-mono font-bold text-slate-800 dark:text-slate-200">
                        {claim.invoiceNumber}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900 dark:text-white">{claim.patientName}</div>
                        <div className="text-[10px] text-slate-400 font-mono">{claim.patientPhone}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                          <Building2 className="w-3.5 h-3.5 text-teal-600" />
                          <span>{claim.tpaName}</span>
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono">Policy: {claim.policyNumber}</div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-700 dark:text-slate-300">
                        ₹{claim.grandTotal.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                        ₹{claim.patientCoPay.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-amber-600 dark:text-amber-400 font-bold">
                        ₹{claim.claimAmount.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-3">
                        <div className="space-y-1">
                          {getStatusBadge(claim.status, claim.isOverdue)}
                          <div className="text-[10px] text-slate-400 flex items-center gap-1">
                            <span>{claim.daysAging} days in system</span>
                            {claim.claimReferenceNumber && <span>• Ref: {claim.claimReferenceNumber}</span>}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedClaim(claim)}
                            className="px-2.5 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 font-bold text-[11px] transition cursor-pointer"
                          >
                            Update
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSingleClaim(claim)}
                            className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition cursor-pointer"
                            title="Delete Claim"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Update Claim Status & Settlement Ref */}
      {selectedClaim && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                  Update TPA Claim: {selectedClaim.tpaName}
                </h3>
                <p className="text-xs text-slate-400">
                  Patient: {selectedClaim.patientName} • Invoice #{selectedClaim.invoiceNumber}
                </p>
              </div>
              <button
                onClick={() => setSelectedClaim(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-bold text-sm p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">Claim Amount:</span>
                <span className="font-mono font-bold text-amber-600">₹{selectedClaim.claimAmount.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Patient Co-Pay:</span>
                <span className="font-mono font-bold text-emerald-600">₹{selectedClaim.patientCoPay.toLocaleString('en-IN')}</span>
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                TPA Reference / UTR Number
              </label>
              <input
                type="text"
                value={actionRefNo}
                onChange={e => setActionRefNo(e.target.value)}
                placeholder="e.g. TPA-UTR-9849204"
                className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent focus:outline-none focus:border-teal-500 font-mono"
              />
            </div>

            <div className="grid grid-cols-3 gap-2 pt-2">
              <button
                type="button"
                disabled={isUpdating}
                onClick={() => handleUpdate('approved')}
                className="py-2 px-2 rounded-xl bg-sky-50 text-sky-700 border border-sky-200 text-xs font-bold hover:bg-sky-100 transition cursor-pointer"
              >
                Pre-Auth Ok
              </button>
              <button
                type="button"
                disabled={isUpdating}
                onClick={() => handleUpdate('settled')}
                className="py-2 px-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition cursor-pointer shadow-xs"
              >
                Settle & Pay
              </button>
              <button
                type="button"
                disabled={isUpdating}
                onClick={() => handleUpdate('rejected')}
                className="py-2 px-2 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold hover:bg-rose-100 transition cursor-pointer"
              >
                Reject
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Batch Delete Confirmation Modal */}
      {isBatchDeleteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-[#0f172a] rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white text-base">
                  Delete {selectedClaimInvoiceIds.length} Selected Claims?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Are you sure you want to permanently delete these insurance claim records and linked invoices? This action cannot be undone.
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900/50 text-xs text-rose-700 dark:text-rose-300">
              <p className="font-semibold">Selected Claims: {selectedClaimInvoiceIds.length}</p>
              <p className="text-[11px] text-rose-600/80 dark:text-rose-400/80 mt-0.5">
                Deleted claims will be removed from TPA aging reports, pre-auth trackers, and financial reconciliations.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isSubmittingBatchDelete}
                onClick={() => setIsBatchDeleteModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmittingBatchDelete}
                onClick={handleBatchDeleteClaims}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold text-xs shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                {isSubmittingBatchDelete ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>{isSubmittingBatchDelete ? 'Deleting...' : `Confirm Delete (${selectedClaimInvoiceIds.length})`}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default InsuranceClaimTracker;
