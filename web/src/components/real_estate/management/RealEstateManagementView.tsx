'use client';

import React, { useState, useEffect } from 'react';
import {
  KeyRound,
  Search,
  Plus,
  Calendar,
  DollarSign,
  AlertCircle,
  CheckCircle2,
  FileText,
  User,
  Wrench,
  Clock
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { RealEstateLease } from '@/types/realEstate';

export const RealEstateManagementView: React.FC = () => {
  const [leases, setLeases] = useState<RealEstateLease[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Form State
  const [formProperty, setFormProperty] = useState('');
  const [formTenant, setFormTenant] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formOwner, setFormOwner] = useState('');
  const [formRent, setFormRent] = useState(35000);
  const [formDeposit, setFormDeposit] = useState(70000);
  const [formEjari, setFormEjari] = useState('');
  const [formCurrency, setFormCurrency] = useState<'AED' | 'INR'>('AED');

  const fetchLeases = async () => {
    try {
      setLoading(true);
      const res = await apiClient('/api/real-estate/leases');
      if (res?.leases) setLeases(res.leases);
    } catch {
      // Fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLeases();
  }, []);

  const handleCreateLease = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        leaseNumber: `LS-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
        propertyTitle: formProperty,
        tenantName: formTenant,
        tenantPhone: formPhone,
        ownerName: formOwner,
        monthlyRent: Number(formRent),
        securityDeposit: Number(formDeposit),
        leaseStartDate: new Date(),
        leaseEndDate: new Date(Date.now() + 365 * 86400000),
        currency: formCurrency,
        status: 'Active',
        ejariOrRegistrationNumber: formEjari || (formCurrency === 'AED' ? 'EJARI-2024-99812' : 'REG-MUM-2024-4410'),
        rentPaymentFrequency: 'Monthly',
        arrearsAmount: 0,
        nextRentDueDate: new Date(Date.now() + 30 * 86400000),
        workOrdersCount: 0
      };

      await apiClient('/api/real-estate/leases', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      setIsModalOpen(false);
      fetchLeases();
    } catch (err: any) {
      alert(`Error creating lease: ${err.message}`);
    }
  };

  const formatPrice = (val: number, cur: string = 'INR') => {
    if (cur === 'AED') return `AED ${val.toLocaleString()}`;
    return `₹${val.toLocaleString()}`;
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
      {/* ── HEADER ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            Property Management & Tenancy Operations
          </h2>
          <p className="text-xs text-slate-500">
            Ejari & Rent agreement compliance, automated payment reminders, arrears tracking and maintenance work orders.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setFormProperty('');
            setFormTenant('');
            setFormPhone('');
            setFormOwner('');
            setIsModalOpen(true);
          }}
          className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition flex items-center gap-1.5 shadow-xs cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>New Tenancy Lease</span>
        </button>
      </div>

      {/* ── LEASE CARDS ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {leases.map((lease) => (
          <div
            key={lease._id}
            className="p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] shadow-xs flex flex-col justify-between space-y-3"
          >
            <div>
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                    {lease.leaseNumber}
                  </span>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white mt-1.5 line-clamp-1">
                    {lease.propertyTitle}
                  </h3>
                </div>

                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                  {lease.status}
                </span>
              </div>

              {/* Tenant & Landlord Info */}
              <div className="mt-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800/80 space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Tenant:</span>
                  <strong className="text-slate-900 dark:text-white">{lease.tenantName}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Contact:</span>
                  <span className="text-slate-700 dark:text-slate-300">{lease.tenantPhone}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Landlord:</span>
                  <span className="text-slate-700 dark:text-slate-300">{lease.ownerName}</span>
                </div>
                {lease.ejariOrRegistrationNumber && (
                  <div className="flex justify-between pt-1 border-t border-slate-200 dark:border-slate-800 text-[10.5px]">
                    <span className="text-slate-500">Statutory ID:</span>
                    <strong className="text-blue-600 dark:text-blue-400">{lease.ejariOrRegistrationNumber}</strong>
                  </div>
                )}
              </div>

              {/* Financial metrics */}
              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div>
                  <div className="text-[10.5px] text-slate-500">Monthly Rent:</div>
                  <div className="font-bold text-sm text-slate-900 dark:text-white">
                    {formatPrice(lease.monthlyRent, lease.currency)}
                  </div>
                </div>
                <div>
                  <div className="text-[10.5px] text-slate-500">Security Deposit:</div>
                  <div className="font-bold text-sm text-slate-700 dark:text-slate-300">
                    {formatPrice(lease.securityDeposit, lease.currency)}
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500">
              <span className="flex items-center gap-1">
                <Wrench className="w-3.5 h-3.5 text-slate-400" />
                <span>{lease.workOrdersCount} Work Orders</span>
              </span>

              <button
                type="button"
                onClick={() => alert(`Rent receipt for ${lease.leaseNumber} generated!`)}
                className="font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Collect Rent →
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* ── CREATE LEASE MODAL ── */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <h3 className="font-bold text-base text-slate-900 dark:text-white">
              Execute New Tenancy Agreement
            </h3>

            <form onSubmit={handleCreateLease} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Property Asset Title *
                </label>
                <input
                  type="text"
                  required
                  value={formProperty}
                  onChange={(e) => setFormProperty(e.target.value)}
                  placeholder="e.g. Marina Bayfront Signature Penthouse"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Tenant Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={formTenant}
                    onChange={(e) => setFormTenant(e.target.value)}
                    placeholder="David Miller"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Tenant Phone *
                  </label>
                  <input
                    type="text"
                    required
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder="+971 55 991 2288"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Landlord / Owner Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={formOwner}
                    onChange={(e) => setFormOwner(e.target.value)}
                    placeholder="Hamdan Al-Maktoum"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Currency Jurisdiction
                  </label>
                  <select
                    value={formCurrency}
                    onChange={(e) => setFormCurrency(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white font-semibold"
                  >
                    <option value="AED">AED (Dubai Ejari)</option>
                    <option value="INR">INR (India Registered Lease)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Monthly Rent ({formCurrency}) *
                  </label>
                  <input
                    type="number"
                    required
                    value={formRent}
                    onChange={(e) => setFormRent(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Security Deposit ({formCurrency})
                  </label>
                  <input
                    type="number"
                    value={formDeposit}
                    onChange={(e) => setFormDeposit(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Ejari Registration No / Legal Ref
                </label>
                <input
                  type="text"
                  value={formEjari}
                  onChange={(e) => setFormEjari(e.target.value)}
                  placeholder="EJARI-2024-99812"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-xs cursor-pointer"
                >
                  Save Lease
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
