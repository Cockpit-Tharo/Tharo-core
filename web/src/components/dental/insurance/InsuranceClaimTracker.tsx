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
  X
} from 'lucide-react';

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
  const [selectedClaim, setSelectedClaim] = useState<ClaimRecord | null>(null);
  const [actionRefNo, setActionRefNo] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);

  // Filtered claims
  const filteredClaims = claims.filter(c => {
    const matchesSearch = 
      c.patientName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.tpaName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.invoiceNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.policyNumber.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === 'all' || c.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  // Analytics totals
  const totalClaimAmount = claims.reduce((sum, c) => sum + c.claimAmount, 0);
  const settledAmount = claims.filter(c => c.status === 'settled').reduce((sum, c) => sum + c.claimAmount, 0);
  const pendingAmount = totalClaimAmount - settledAmount;
  const overdueCount = claims.filter(c => c.isOverdue).length;

  const getStatusBadge = (status: ClaimRecord['status'], isOverdue: boolean) => {
    switch (status) {
      case 'settled':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" />
            <span>Settled / Reconciled</span>
          </span>
        );
      case 'approved':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" />
            <span>Pre-Auth Approved</span>
          </span>
        );
      case 'rejected':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 flex items-center gap-1">
            <XCircle className="w-3 h-3" />
            <span>Rejected by TPA</span>
          </span>
        );
      case 'submitted':
      default:
        return (
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 border ${
            isOverdue 
              ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-800' 
              : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
          }`}>
            <Clock className="w-3 h-3" />
            <span>{isOverdue ? 'Overdue (>30d)' : 'Claim Submitted'}</span>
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
          <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Total Claims Filed</div>
          <div className="text-xl font-black text-slate-900 dark:text-white mt-1 font-mono">
            ₹{totalClaimAmount.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">{claims.length} claims on file</div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs">
          <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Settled & Reconciled</div>
          <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-1 font-mono">
            ₹{settledAmount.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-0.5">Direct to clinic bank</div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs">
          <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Receivables In-Flight</div>
          <div className="text-xl font-black text-amber-600 dark:text-amber-400 mt-1 font-mono">
            ₹{pendingAmount.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-amber-600 dark:text-amber-400 mt-0.5">Awaiting TPA dispatch</div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs">
          <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Overdue Claims (&gt;30 Days)</div>
          <div className="text-xl font-black text-rose-600 dark:text-rose-400 mt-1 font-mono">
            {overdueCount} Nos
          </div>
          <div className="text-[11px] text-rose-500 mt-0.5">Requires TPA escalation</div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs">
        <div className="relative flex-1 min-w-[200px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search by Patient, TPA (Star Health, MediBuddy) or Policy #"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 focus:outline-none focus:border-teal-500"
          />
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

      {/* Main Claims Table */}
      <div className="flex-1 bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden flex flex-col">
        <div className="overflow-x-auto flex-1">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-900/80 text-[11px] font-bold text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800">
                <th className="py-3 px-3">Invoice #</th>
                <th className="py-3 px-3">Patient Details</th>
                <th className="py-3 px-3">TPA / Corporate Insurer</th>
                <th className="py-3 px-3 text-right">Procedure Total</th>
                <th className="py-3 px-3 text-right">Patient Co-Pay (30%)</th>
                <th className="py-3 px-3 text-right">Claim Amount (70%)</th>
                <th className="py-3 px-3">Status & Aging</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredClaims.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400 text-xs">
                    No insurance or corporate claims matching filter.
                  </td>
                </tr>
              ) : (
                filteredClaims.map((claim) => (
                  <tr key={claim.invoiceId} className="hover:bg-slate-50/60 dark:hover:bg-slate-900/40">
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
                      <button
                        type="button"
                        onClick={() => setSelectedClaim(claim)}
                        className="px-2.5 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 font-bold text-[11px] transition cursor-pointer"
                      >
                        Update
                      </button>
                    </td>
                  </tr>
                ))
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
    </div>
  );
};

export default InsuranceClaimTracker;
