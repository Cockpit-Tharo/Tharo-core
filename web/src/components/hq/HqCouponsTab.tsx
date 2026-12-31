'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  Loader2,
  Plus,
  Search,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { hqFetch } from '@/lib/hqApi';

export interface HqCouponRecord {
  _id: string;
  code: string;
  title?: string;
  internalNote?: string;
  discountType: 'percent' | 'flat_inr';
  discountValue: number;
  maxDiscountInr?: number | null;
  minOrderInr?: number | null;
  applicableVerticals: string[];
  applicablePlans: string[];
  applicableOrderTypes: string[];
  restrictedEmail?: string | null;
  validFrom?: string | null;
  validUntil?: string | null;
  maxTotalUses?: number | null;
  maxUsesPerUser: number;
  usedCount: number;
  allowFreeActivation: boolean;
  isActive: boolean;
  lastUsedAt?: string | null;
  createdAt: string;
}

interface CouponSummary {
  totalCount: number;
  activeCount: number;
  totalRedemptions: number;
  totalDiscountInr: number;
  discountedOrders: number;
}

interface CouponFormState {
  code: string;
  title: string;
  internalNote: string;
  discountType: 'percent' | 'flat_inr';
  discountValue: string;
  maxDiscountInr: string;
  minOrderInr: string;
  verticalScope: 'all' | 'salon';
  applicablePlans: string[];
  applicableOrderTypes: string[];
  restrictedEmail: string;
  validUntil: string;
  maxTotalUses: string;
  maxUsesPerUser: string;
  allowFreeActivation: boolean;
  isActive: boolean;
}

const PLAN_OPTIONS = ['basic', 'pro', 'ultra'] as const;
const ORDER_TYPE_OPTIONS = [
  { id: 'new_workspace', label: 'New Workspace' },
  { id: 'plan_upgrade', label: 'Plan Upgrade' },
  { id: 'pipo_credit_pack', label: 'Pipo Packs' },
  { id: 'calling_credit_pack', label: 'Calling Packs' },
] as const;

const PREVIEW_PLANS = [
  { id: 'basic', label: 'Basic', price: 2499 },
  { id: 'pro', label: 'Pro', price: 4999 },
  { id: 'ultra', label: 'Ultra', price: 9999 },
];

function formatInr(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

function emptyForm(): CouponFormState {
  return {
    code: '',
    title: '',
    internalNote: '',
    discountType: 'percent',
    discountValue: '20',
    maxDiscountInr: '1500',
    minOrderInr: '',
    verticalScope: 'salon',
    applicablePlans: ['all'],
    applicableOrderTypes: ['new_workspace', 'plan_upgrade'],
    restrictedEmail: '',
    validUntil: '',
    maxTotalUses: '25',
    maxUsesPerUser: '1',
    allowFreeActivation: false,
    isActive: true,
  };
}

function couponToForm(c: HqCouponRecord): CouponFormState {
  return {
    code: c.code,
    title: c.title || '',
    internalNote: c.internalNote || '',
    discountType: c.discountType,
    discountValue: String(c.discountValue),
    maxDiscountInr: c.maxDiscountInr ? String(c.maxDiscountInr) : '',
    minOrderInr: c.minOrderInr ? String(c.minOrderInr) : '',
    verticalScope: c.applicableVerticals?.includes('salon') && !c.applicableVerticals?.includes('all') ? 'salon' : 'all',
    applicablePlans: c.applicablePlans?.length ? c.applicablePlans : ['all'],
    applicableOrderTypes: c.applicableOrderTypes?.length
      ? c.applicableOrderTypes
      : ['new_workspace', 'plan_upgrade'],
    restrictedEmail: c.restrictedEmail || '',
    validUntil: c.validUntil ? new Date(c.validUntil).toISOString().slice(0, 10) : '',
    maxTotalUses: c.maxTotalUses ? String(c.maxTotalUses) : '',
    maxUsesPerUser: String(c.maxUsesPerUser || 1),
    allowFreeActivation: Boolean(c.allowFreeActivation),
    isActive: Boolean(c.isActive),
  };
}

export default function HqCouponsTab({
  onNotice,
}: {
  onNotice?: (msg: string) => void;
}) {
  const [coupons, setCoupons] = useState<HqCouponRecord[]>([]);
  const [summary, setSummary] = useState<CouponSummary>({
    totalCount: 0,
    activeCount: 0,
    totalRedemptions: 0,
    totalDiscountInr: 0,
    discountedOrders: 0,
  });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'paused'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<HqCouponRecord | null>(null);
  const [form, setForm] = useState<CouponFormState>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadCoupons = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      if (search.trim()) qs.set('search', search.trim());
      const res = await hqFetch<{
        success?: boolean;
        coupons?: HqCouponRecord[];
        summary?: CouponSummary;
        error?: string;
      }>(`/coupons${qs.toString() ? `?${qs.toString()}` : ''}`);
      if (res.ok && res.data) {
        setCoupons(Array.isArray(res.data.coupons) ? res.data.coupons : []);
        if (res.data.summary) setSummary(res.data.summary);
      } else {
        onNotice?.(res.data?.error || 'Could not load promo coupons.');
      }
    } catch {
      onNotice?.('Could not load promo coupons.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, onNotice]);

  useEffect(() => {
    void loadCoupons();
  }, [loadCoupons]);

  const openCreateModal = () => {
    setEditingCoupon(null);
    setForm(emptyForm());
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (coupon: HqCouponRecord) => {
    setEditingCoupon(coupon);
    setForm(couponToForm(coupon));
    setFormError(null);
    setModalOpen(true);
  };

  const applyPreset = (preset: 'launch20' | 'private1k' | 'vipfree') => {
    setFormError(null);
    if (preset === 'launch20') {
      setForm({
        ...emptyForm(),
        code: 'LAUNCH20',
        title: 'Founding Launch Offer (20% Off)',
        discountType: 'percent',
        discountValue: '20',
        maxDiscountInr: '1500',
        maxTotalUses: '25',
      });
    } else if (preset === 'private1k') {
      setForm({
        ...emptyForm(),
        code: 'SALON1000',
        title: 'Direct Sales Discount',
        discountType: 'flat_inr',
        discountValue: '1000',
        maxDiscountInr: '',
        minOrderInr: '4999',
        maxTotalUses: '1',
      });
    } else {
      setForm({
        ...emptyForm(),
        code: 'VIPPILOT100',
        title: 'Pilot Partner Complimentary Month',
        discountType: 'percent',
        discountValue: '100',
        maxDiscountInr: '',
        maxTotalUses: '1',
        allowFreeActivation: true,
      });
    }
  };

  const handleCopyShareUrl = async (coupon: HqCouponRecord) => {
    const shareUrl = `https://tharo.tech/onboarding?coupon=${encodeURIComponent(coupon.code)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedId(coupon._id);
      onNotice?.(`Copied onboarding link for ${coupon.code}.`);
      setTimeout(() => setCopiedId((prev) => (prev === coupon._id ? null : prev)), 1800);
    } catch {
      onNotice?.(`Onboarding link: ${shareUrl}`);
    }
  };

  const togglePlanSelection = (planId: string) => {
    setForm((prev) => {
      if (planId === 'all') return { ...prev, applicablePlans: ['all'] };
      const withoutAll = prev.applicablePlans.filter((p) => p !== 'all');
      const next = withoutAll.includes(planId)
        ? withoutAll.filter((p) => p !== planId)
        : [...withoutAll, planId];
      return {
        ...prev,
        applicablePlans: next.length === 0 || next.length === PLAN_OPTIONS.length ? ['all'] : next,
      };
    });
  };

  const toggleOrderTypeSelection = (ot: string) => {
    setForm((prev) => {
      const exists = prev.applicableOrderTypes.includes(ot);
      const next = exists
        ? prev.applicableOrderTypes.filter((x) => x !== ot)
        : [...prev.applicableOrderTypes, ot];
      return {
        ...prev,
        applicableOrderTypes: next.length > 0 ? next : ['new_workspace'],
      };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const normalizedCode = form.code.trim().replace(/\s+/g, '').toUpperCase();
    if (!/^[A-Z0-9_-]{3,32}$/.test(normalizedCode)) {
      setFormError('Code must be 3 to 32 characters (letters, numbers, dash, or underscore).');
      return;
    }

    const discVal = Number(form.discountValue);
    if (!Number.isFinite(discVal) || discVal < 1) {
      setFormError('Discount value must be greater than zero.');
      return;
    }
    if (form.discountType === 'percent' && discVal > 100) {
      setFormError('Percentage discount cannot exceed 100%.');
      return;
    }

    const trimmedEmail = form.restrictedEmail.trim().toLowerCase();
    const maxUsesNum = form.maxTotalUses.trim() ? Number(form.maxTotalUses.trim()) : null;
    if (form.allowFreeActivation && !trimmedEmail && (!maxUsesNum || maxUsesNum < 1)) {
      setFormError('Free 0-INR activation coupons require either a Restricted Email or a Total Max Uses cap.');
      return;
    }

    const payload = {
      code: normalizedCode,
      title: form.title.trim(),
      internalNote: form.internalNote.trim(),
      discountType: form.discountType,
      discountValue: discVal,
      maxDiscountInr:
        form.discountType === 'percent' && form.maxDiscountInr.trim()
          ? Number(form.maxDiscountInr.trim())
          : null,
      minOrderInr: form.minOrderInr.trim() ? Number(form.minOrderInr.trim()) : null,
      applicableVerticals: form.verticalScope === 'salon' ? ['salon'] : ['all'],
      applicablePlans: form.applicablePlans.length ? form.applicablePlans : ['all'],
      applicableOrderTypes: form.applicableOrderTypes.length
        ? form.applicableOrderTypes
        : ['new_workspace', 'plan_upgrade'],
      restrictedEmail: trimmedEmail || null,
      validUntil: form.validUntil.trim()
        ? new Date(`${form.validUntil.trim()}T23:59:59.999Z`).toISOString()
        : null,
      maxTotalUses: maxUsesNum,
      maxUsesPerUser: Math.max(1, Number(form.maxUsesPerUser || 1)),
      allowFreeActivation: form.allowFreeActivation,
      isActive: form.isActive,
    };

    setSaving(true);
    try {
      const res = editingCoupon
        ? await hqFetch<{ success?: boolean; error?: string }>(
            `/coupons/${encodeURIComponent(editingCoupon._id)}`,
            { method: 'PATCH', body: JSON.stringify(payload) }
          )
        : await hqFetch<{ success?: boolean; error?: string }>('/coupons', {
            method: 'POST',
            body: JSON.stringify(payload),
          });

      if (!res.ok) {
        setFormError(res.data?.error || 'Could not save coupon.');
        return;
      }

      onNotice?.(editingCoupon ? `Updated coupon ${normalizedCode}.` : `Created coupon ${normalizedCode}.`);
      setModalOpen(false);
      await loadCoupons();
    } catch {
      setFormError('Network error while saving coupon.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (coupon: HqCouponRecord) => {
    const res = await hqFetch<{ success?: boolean; error?: string }>(
      `/coupons/${encodeURIComponent(coupon._id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !coupon.isActive }),
      }
    );
    if (res.ok) {
      onNotice?.(`${coupon.code} is now ${!coupon.isActive ? 'active' : 'paused'}.`);
      await loadCoupons();
    } else {
      onNotice?.(res.data?.error || 'Unable to toggle coupon status.');
    }
  };

  const handleDeleteOrArchive = async (coupon: HqCouponRecord) => {
    const res = await hqFetch<{ success?: boolean; message?: string; error?: string }>(
      `/coupons/${encodeURIComponent(coupon._id)}`,
      { method: 'DELETE' }
    );
    if (res.ok) {
      onNotice?.(res.data?.message || `Removed ${coupon.code}.`);
      await loadCoupons();
    } else {
      onNotice?.(res.data?.error || 'Unable to delete coupon.');
    }
  };

  return (
    <div className="space-y-4">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-4">
          <div className="text-[12px] text-[#5c6670] dark:text-[#9ca3af]">Active Coupons</div>
          <div className="mt-1.5 text-[22px] font-semibold tabular-nums">
            {summary.activeCount}
            <span className="text-[12px] font-normal text-[#5c6670] dark:text-[#9ca3af]">
              {' '}/ {summary.totalCount} total
            </span>
          </div>
        </div>
        <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-4">
          <div className="text-[12px] text-[#5c6670] dark:text-[#9ca3af]">Total Redemptions</div>
          <div className="mt-1.5 text-[22px] font-semibold tabular-nums">
            {summary.totalRedemptions.toLocaleString('en-IN')}
          </div>
        </div>
        <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-4">
          <div className="text-[12px] text-[#5c6670] dark:text-[#9ca3af]">Discounts Granted (Paid)</div>
          <div className="mt-1.5 text-[22px] font-semibold tabular-nums">
            {formatInr(summary.totalDiscountInr)}
          </div>
        </div>
      </div>

      {/* Filter & Create Row */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 h-8 px-2.5 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#14161c]">
            <Search className="h-3.5 w-3.5 text-[#5c6670]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code, email, or note"
              className="w-48 bg-transparent text-[12px] outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'paused')}
            className="h-8 px-2.5 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#14161c] text-[12px] font-medium"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="paused">Paused Only</option>
          </select>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="h-8 px-3.5 rounded-xl bg-[#0d3b2e] hover:bg-[#082920] dark:bg-white dark:hover:bg-[#e5e7eb] text-[#f7f6ec] dark:text-[#111827] text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Create Coupon</span>
        </button>
      </div>

      {/* Coupons Table */}
      <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[12px]">
            <thead>
              <tr className="border-b border-black/[0.06] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.02] text-[#5c6670] dark:text-[#9ca3af]">
                <th className="py-2.5 px-3 text-left font-semibold">Code</th>
                <th className="py-2.5 px-3 text-left font-semibold">Offer</th>
                <th className="py-2.5 px-3 text-left font-semibold">Scope &amp; Lock</th>
                <th className="py-2.5 px-3 text-center font-semibold">Usage</th>
                <th className="py-2.5 px-3 text-center font-semibold">Status</th>
                <th className="py-2.5 px-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
              {coupons.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#5c6670] dark:text-[#9ca3af]">
                    {loading ? 'Loading coupons...' : 'No promo coupons created yet.'}
                  </td>
                </tr>
              ) : (
                coupons.map((c) => {
                  const offerLabel =
                    c.discountType === 'percent'
                      ? `${c.discountValue}% off${c.maxDiscountInr ? ` (max ${formatInr(c.maxDiscountInr)})` : ''}`
                      : `${formatInr(c.discountValue)} flat off`;
                  const isExpired = Boolean(c.validUntil && new Date(c.validUntil) < new Date());
                  return (
                    <tr key={c._id} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02]">
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-semibold text-[12.5px]">{c.code}</span>
                          <button
                            type="button"
                            onClick={() => void handleCopyShareUrl(c)}
                            title="Copy onboarding share link"
                            className="p-1 rounded-md hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-[#5c6670] dark:text-[#9ca3af] cursor-pointer"
                          >
                            {copiedId === c._id ? (
                              <Check className="h-3 w-3 text-emerald-600" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>
                        </div>
                        {c.title && (
                          <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af] truncate max-w-[200px]">
                            {c.title}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium">{offerLabel}</div>
                        <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af]">
                          {c.minOrderInr ? `Min ${formatInr(c.minOrderInr)} · ` : ''}
                          {c.allowFreeActivation ? 'Allows 0-INR activation' : 'Min ₹1 Cashfree floor'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="text-[11.5px] font-medium">
                          {c.applicableVerticals.join(', ')} · {c.applicablePlans.join(', ')}
                        </div>
                        <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af]">
                          {c.restrictedEmail ? `Locked: ${c.restrictedEmail}` : 'Open to any account'}
                          {c.validUntil
                            ? ` · Ends ${new Date(c.validUntil).toLocaleDateString('en-IN')}`
                            : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center tabular-nums">
                        <span className="font-semibold">{c.usedCount}</span>
                        <span className="text-[#5c6670] dark:text-[#9ca3af]">
                          {' '}/ {c.maxTotalUses ?? 'Unlimited'}
                        </span>
                        <div className="text-[10.5px] text-[#5c6670] dark:text-[#9ca3af]">
                          {c.maxUsesPerUser}/user
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => void handleToggleActive(c)}
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase cursor-pointer ${
                            isExpired
                              ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                              : c.isActive
                              ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                              : 'bg-amber-500/12 text-amber-800 dark:text-amber-300'
                          }`}
                        >
                          {isExpired ? 'Expired' : c.isActive ? 'Active' : 'Paused'}
                        </button>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(c)}
                            title="Edit coupon"
                            className="p-1.5 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteOrArchive(c)}
                            title={c.usedCount > 0 ? 'Archive coupon' : 'Delete coupon'}
                            className="p-1.5 rounded-lg hover:bg-rose-500/10 text-rose-600 dark:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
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

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#14161c] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-black/[0.07] dark:border-white/[0.08] pb-3">
              <div className="flex items-center gap-2">
                <Tag className="h-4 w-4 text-[#0d3b2e] dark:text-emerald-400" />
                <h3 className="text-[15px] font-semibold">
                  {editingCoupon ? `Edit Coupon (${editingCoupon.code})` : 'Create SaaS Promo Coupon'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-black/[0.05] dark:hover:bg-white/[0.08] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!editingCoupon && (
              <div className="flex flex-wrap items-center gap-2 text-[11.5px]">
                <span className="text-[#5c6670] dark:text-[#9ca3af] font-medium">Quick presets:</span>
                <button
                  type="button"
                  onClick={() => applyPreset('launch20')}
                  className="px-2.5 py-1 rounded-lg border border-black/[0.1] dark:border-white/[0.12] hover:bg-black/[0.03] dark:hover:bg-white/[0.05] cursor-pointer"
                >
                  Launch 20% Off
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('private1k')}
                  className="px-2.5 py-1 rounded-lg border border-black/[0.1] dark:border-white/[0.12] hover:bg-black/[0.03] dark:hover:bg-white/[0.05] cursor-pointer"
                >
                  Private ₹1,000 Deal
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('vipfree')}
                  className="px-2.5 py-1 rounded-lg border border-black/[0.1] dark:border-white/[0.12] hover:bg-black/[0.03] dark:hover:bg-white/[0.05] cursor-pointer"
                >
                  VIP Pilot Free (₹0)
                </button>
              </div>
            )}

            {formError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[12px] text-rose-700 dark:text-rose-300">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4 text-[12.5px]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Coupon Code</label>
                  <input
                    value={form.code}
                    disabled={Boolean(editingCoupon && editingCoupon.usedCount > 0)}
                    onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                    placeholder="e.g. LAUNCH20"
                    className="w-full h-9 px-3 rounded-xl border border-black/[0.12] dark:border-white/[0.15] bg-transparent font-mono uppercase disabled:opacity-60"
                    required
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Public Title (Optional)</label>
                  <input
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="e.g. Founding Salon Partner Offer"
                    className="w-full h-9 px-3 rounded-xl border border-black/[0.12] dark:border-white/[0.15] bg-transparent"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium mb-1">Discount Type</label>
                  <select
                    value={form.discountType}
                    onChange={(e) =>
                      setForm({ ...form, discountType: e.target.value as 'percent' | 'flat_inr' })
                    }
                    className="w-full h-9 px-3 rounded-xl border border-black/[0.12] dark:border-white/[0.15] bg-white dark:bg-[#14161c]"
                  >
                    <option value="percent">Percentage (%)</option>
                    <option value="flat_inr">Flat Amount (INR)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">
                    {form.discountType === 'percent' ? 'Percent Off (%)' : 'Flat Discount (INR)'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={form.discountType === 'percent' ? 100 : 500000}
                    value={form.discountValue}
                    onChange={(e) => setForm({ ...form, discountValue: e.target.value })}
                    className="w-full h-9 px-3 rounded-xl border border-black/[0.12] dark:border-white/[0.15] bg-transparent"
                    required
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">
                    {form.discountType === 'percent' ? 'Max Discount Cap (INR)' : 'Min Order Amount (INR)'}
                  </label>
                  {form.discountType === 'percent' ? (
                    <input
                      type="number"
                      min={1}
                      placeholder="No cap"
                      value={form.maxDiscountInr}
                      onChange={(e) => setForm({ ...form, maxDiscountInr: e.target.value })}
                      className="w-full h-9 px-3 rounded-xl border border-black/[0.12] dark:border-white/[0.15] bg-transparent"
                    />
                  ) : (
                    <input
                      type="number"
                      min={0}
                      placeholder="No minimum"
                      value={form.minOrderInr}
                      onChange={(e) => setForm({ ...form, minOrderInr: e.target.value })}
                      className="w-full h-9 px-3 rounded-xl border border-black/[0.12] dark:border-white/[0.15] bg-transparent"
                    />
                  )}
                </div>
              </div>

              {form.discountType === 'percent' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium mb-1">Min Order Amount (INR)</label>
                    <input
                      type="number"
                      min={0}
                      placeholder="No minimum"
                      value={form.minOrderInr}
                      onChange={(e) => setForm({ ...form, minOrderInr: e.target.value })}
                      className="w-full h-9 px-3 rounded-xl border border-black/[0.12] dark:border-white/[0.15] bg-transparent"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Vertical Scope</label>
                    <select
                      value={form.verticalScope}
                      onChange={(e) => setForm({ ...form, verticalScope: e.target.value as 'all' | 'salon' })}
                      className="w-full h-9 px-3 rounded-xl border border-black/[0.12] dark:border-white/[0.15] bg-white dark:bg-[#14161c]"
                    >
                      <option value="salon">Salon OS Only</option>
                      <option value="all">All Verticals</option>
                    </select>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1.5">Eligible Plans</label>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => togglePlanSelection('all')}
                      className={`px-2.5 py-1 rounded-lg border text-[11.5px] cursor-pointer ${
                        form.applicablePlans.includes('all')
                          ? 'border-[#0d3b2e] bg-[#0d3b2e]/10 font-semibold dark:border-emerald-400'
                          : 'border-black/[0.12] dark:border-white/[0.14]'
                      }`}
                    >
                      All Plans
                    </button>
                    {PLAN_OPTIONS.map((p) => {
                      const active = form.applicablePlans.includes(p);
                      return (
                        <button
                          key={p}
                          type="button"
                          onClick={() => togglePlanSelection(p)}
                          className={`px-2.5 py-1 rounded-lg border text-[11.5px] capitalize cursor-pointer ${
                            active
                              ? 'border-[#0d3b2e] bg-[#0d3b2e]/10 font-semibold dark:border-emerald-400'
                              : 'border-black/[0.12] dark:border-white/[0.14]'
                          }`}
                        >
                          {p}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block font-medium mb-1.5">Eligible Purchase Types</label>
                  <div className="flex flex-wrap gap-1.5">
                    {ORDER_TYPE_OPTIONS.map((ot) => {
                      const active = form.applicableOrderTypes.includes(ot.id);
                      return (
                        <button
                          key={ot.id}
                          type="button"
                          onClick={() => toggleOrderTypeSelection(ot.id)}
                          className={`px-2.5 py-1 rounded-lg border text-[11.5px] cursor-pointer ${
                            active
                              ? 'border-[#0d3b2e] bg-[#0d3b2e]/10 font-semibold dark:border-emerald-400'
                              : 'border-black/[0.12] dark:border-white/[0.14]'
                          }`}
                        >
                          {ot.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Restrict to Email (1-on-1 Deal Lock)</label>
                  <input
                    type="email"
                    placeholder="Optional (leave blank for anyone)"
                    value={form.restrictedEmail}
                    onChange={(e) => setForm({ ...form, restrictedEmail: e.target.value })}
                    className="w-full h-9 px-3 rounded-xl border border-black/[0.12] dark:border-white/[0.15] bg-transparent"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Expiry Date (Optional)</label>
                  <input
                    type="date"
                    value={form.validUntil}
                    onChange={(e) => setForm({ ...form, validUntil: e.target.value })}
                    className="w-full h-9 px-3 rounded-xl border border-black/[0.12] dark:border-white/[0.15] bg-transparent"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Total Max Uses (Global Cap)</label>
                  <input
                    type="number"
                    min={1}
                    placeholder="Unlimited (leave blank)"
                    value={form.maxTotalUses}
                    onChange={(e) => setForm({ ...form, maxTotalUses: e.target.value })}
                    className="w-full h-9 px-3 rounded-xl border border-black/[0.12] dark:border-white/[0.15] bg-transparent"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Max Uses Per Account</label>
                  <input
                    type="number"
                    min={1}
                    value={form.maxUsesPerUser}
                    onChange={(e) => setForm({ ...form, maxUsesPerUser: e.target.value })}
                    className="w-full h-9 px-3 rounded-xl border border-black/[0.12] dark:border-white/[0.15] bg-transparent"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium mb-1">Founder Internal Note (Private)</label>
                <input
                  value={form.internalNote}
                  onChange={(e) => setForm({ ...form, internalNote: e.target.value })}
                  placeholder="e.g. Negotiated with Riya Salon on WhatsApp call"
                  className="w-full h-9 px-3 rounded-xl border border-black/[0.12] dark:border-white/[0.15] bg-transparent"
                />
              </div>

              <div className="rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-black/[0.02] dark:bg-white/[0.03] p-3 space-y-2">
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.allowFreeActivation}
                    onChange={(e) => setForm({ ...form, allowFreeActivation: e.target.checked })}
                    className="mt-0.5"
                  />
                  <span>
                    <strong>Allow 0-INR Free Server Activation (Bypass Cashfree)</strong>
                    <span className="block text-[11px] text-[#5c6670] dark:text-[#9ca3af]">
                      When enabled and final price reaches ₹0, the workspace activates immediately without Cashfree. Requires Restricted Email or Total Max Uses cap.
                    </span>
                  </span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                  />
                  <span>Coupon is active right away</span>
                </label>
              </div>

              {/* Live Price Preview across Salon Plans */}
              <div className="rounded-xl border border-black/[0.08] dark:border-white/[0.1] p-3">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5c6670] dark:text-[#9ca3af] mb-2">
                  Live Price Preview (Salon OS)
                </div>
                <div className="grid grid-cols-3 gap-2 text-[11.5px]">
                  {PREVIEW_PLANS.map((p) => {
                    const eligible =
                      form.applicablePlans.includes('all') || form.applicablePlans.includes(p.id);
                    const minOk =
                      !form.minOrderInr.trim() || p.price >= Number(form.minOrderInr.trim());
                    const val = Number(form.discountValue || 0);
                    let disc = 0;
                    if (eligible && minOk && val > 0) {
                      if (form.discountType === 'percent') {
                        disc = Math.round((p.price * Math.min(100, val)) / 100);
                        if (form.maxDiscountInr.trim()) {
                          disc = Math.min(disc, Math.round(Number(form.maxDiscountInr.trim())));
                        }
                      } else {
                        disc = Math.round(val);
                      }
                      disc = Math.max(0, Math.min(p.price, disc));
                    }
                    const rawNet = Math.max(0, p.price - disc);
                    const net =
                      eligible && minOk
                        ? form.allowFreeActivation && rawNet === 0
                          ? 0
                          : Math.max(1, rawNet)
                        : p.price;

                    return (
                      <div
                        key={p.id}
                        className="rounded-lg border border-black/[0.07] dark:border-white/[0.08] p-2"
                      >
                        <div className="font-semibold">{p.label}</div>
                        <div className="tabular-nums text-[12.5px] font-semibold text-[#0d3b2e] dark:text-emerald-400">
                          {formatInr(net)}
                        </div>
                        <div className="text-[10.5px] text-[#5c6670] dark:text-[#9ca3af]">
                          {eligible && minOk ? `Base ${formatInr(p.price)}` : 'Not eligible'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-9 px-4 rounded-xl border border-black/[0.12] dark:border-white/[0.15] text-[12.5px] font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 px-4 rounded-xl bg-[#0d3b2e] hover:bg-[#082920] dark:bg-white dark:hover:bg-[#e5e7eb] text-[#f7f6ec] dark:text-[#111827] text-[12.5px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{editingCoupon ? 'Save Changes' : 'Create Coupon'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
