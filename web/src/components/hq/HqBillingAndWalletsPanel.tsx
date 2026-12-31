'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CreditCard,
  Download,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { hqFetch } from '@/lib/hqApi';
import HqCouponsTab from '@/components/hq/HqCouponsTab';

interface BillingOverviewResponse {
  success?: boolean;
  daysWindow: number;
  cashfree: {
    environment: 'production' | 'sandbox';
    configured: boolean;
  };
  gemini: {
    model: string;
    configured: boolean;
    costInrWindow: number;
    requestsWindow: number;
    tokensWindow: number;
  };
  revenue: {
    allTimeTotalInr: number;
    windowTotalInr: number;
    windowSubscriptionsInr: number;
    windowAddonsInr: number;
    windowWalletCreditsInr: number;
    pendingOrdersCount: number;
    failedOrdersCount: number;
  };
  liabilities: {
    totalPipoUnallocatedCredits: number;
    totalPipoBranchCredits: number;
    totalPipoCredits: number;
    totalCallingCredits: number;
    totalInrWalletLiability: number;
  };
  workspaceBalances: WorkspaceBalanceRow[];
}

interface WorkspaceBalanceRow {
  tenantId: string;
  name: string;
  slug: string;
  vertical: string;
  planTier: string;
  billingStatus: string;
  active: boolean;
  inrWalletBalance: number;
  pipoUnallocatedCredits: number;
  pipoBranchAllocatedCredits: number;
  pipoTotalCredits: number;
  pipoUsedThisCycle: number;
  callingCredits: number;
  didActive: boolean;
}

interface HqOrderRow {
  _id: string;
  orderId: string;
  orderType: string;
  workspaceName: string;
  workspaceSlug: string | null;
  tenantId: string | null;
  vertical: string;
  planTier: string;
  packId: string | null;
  credits: number | null;
  amountInr: number;
  originalAmountInr?: number;
  discountInr?: number;
  couponCode?: string | null;
  provider?: string;
  currency: string;
  status: 'pending' | 'paid' | 'failed';
  cfPaymentId: string | null;
  ownerName: string;
  ownerEmailMasked: string;
  paidAt: string | null;
  createdAt: string;
}

interface HqTxRow {
  _id: string;
  tenantId: string;
  workspaceName: string;
  vertical: string;
  walletScope: 'inr' | 'pipo_credits' | 'calling_credits';
  type: 'credit' | 'debit';
  amount: number;
  creditsDelta: number | null;
  packPriceInr: number | null;
  balanceBefore: number;
  balanceAfter: number;
  category: string;
  description: string;
  reference: string | null;
  branchId: string | null;
  performedBy: string;
  createdAt: string;
}

interface WorkspaceDrilldownData {
  workspace: {
    tenantId: string;
    name: string;
    slug: string;
    vertical: string;
    planTier: string;
    billingStatus: string;
    inrWalletBalance: number;
    pipoCredits: {
      planTierKey: string | null;
      monthlyQuota: number;
      monthlyRemaining: number;
      topUpBalance: number;
      unallocatedPool: number;
      branchAllocatedTotal: number;
      totalAvailable: number;
      usedThisCycle: number;
      branchAllocations: Array<{ branchId: string; branchName?: string; balance: number; usedThisCycle?: number }>;
    };
    callingCredits: {
      didActive: boolean;
      monthlyRemaining: number;
      topUpBalance: number;
    };
    aiCost30d: { costInr: number; requests: number; tokens: number };
  };
  orders: Array<{
    _id: string;
    orderId: string;
    orderType: string;
    amountInr: number;
    status: string;
    cfPaymentId?: string;
    createdAt: string;
    paidAt?: string;
  }>;
  transactions: Array<{
    _id: string;
    walletScope: string;
    type: 'credit' | 'debit';
    amount: number;
    packPriceInr?: number;
    balanceBefore: number;
    balanceAfter: number;
    category: string;
    description: string;
    createdAt: string;
  }>;
}

function formatInr(amount: number): string {
  return `₹${Number(amount || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function csvSafe(val: unknown): string {
  const s = String(val ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

function labelOrderType(t: string): string {
  switch (t) {
    case 'new_workspace':
      return 'New Plan';
    case 'plan_upgrade':
      return 'Plan Upgrade';
    case 'pipo_credit_pack':
      return 'Pipo AI Pack';
    case 'calling_credit_pack':
      return 'Calling Pack';
    case 'india_did_activation':
      return '+91 DID Setup';
    case 'meta_wallet_recharge':
      return 'Wallet Top-up';
    default:
      return t;
  }
}

export default function HqBillingAndWalletsPanel({
  onNotice,
}: {
  onNotice?: (msg: string) => void;
}) {
  const [subTab, setSubTab] = useState<'orders' | 'transactions' | 'balances' | 'coupons'>('orders');
  const [daysWindow, setDaysWindow] = useState<7 | 30 | 90>(30);
  const [overview, setOverview] = useState<BillingOverviewResponse | null>(null);
  const [orders, setOrders] = useState<HqOrderRow[]>([]);
  const [transactions, setTransactions] = useState<HqTxRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [orderStatusFilter, setOrderStatusFilter] = useState('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [txScopeFilter, setTxScopeFilter] = useState('all');
  const [txTypeFilter, setTxTypeFilter] = useState('all');

  const [drilldown, setDrilldown] = useState<WorkspaceDrilldownData | null>(null);
  const [drilldownLoading, setDrilldownLoading] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const orderQs = new URLSearchParams({ limit: '50' });
      if (orderStatusFilter !== 'all') orderQs.set('status', orderStatusFilter);
      if (orderSearch.trim()) orderQs.set('search', orderSearch.trim());

      const txQs = new URLSearchParams({ limit: '60' });
      if (txScopeFilter !== 'all') txQs.set('walletScope', txScopeFilter);
      if (txTypeFilter !== 'all') txQs.set('type', txTypeFilter);

      const [ovRes, ordRes, txRes] = await Promise.all([
        hqFetch<BillingOverviewResponse>(`/billing/overview?days=${daysWindow}`),
        hqFetch<{ orders?: HqOrderRow[] }>(`/billing/orders?${orderQs.toString()}`),
        hqFetch<{ transactions?: HqTxRow[] }>(`/billing/transactions?${txQs.toString()}`),
      ]);

      if (ovRes.ok && ovRes.data) setOverview(ovRes.data);
      if (ordRes.ok && Array.isArray(ordRes.data?.orders)) setOrders(ordRes.data.orders);
      if (txRes.ok && Array.isArray(txRes.data?.transactions)) setTransactions(txRes.data.transactions);
    } catch {
      onNotice?.('Could not refresh HQ billing ledger.');
    } finally {
      setLoading(false);
    }
  }, [daysWindow, orderStatusFilter, orderSearch, txScopeFilter, txTypeFilter, onNotice]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openWorkspaceDrilldown = async (tenantId: string) => {
    setDrilldownLoading(true);
    try {
      const res = await hqFetch<WorkspaceDrilldownData>(
        `/workspaces/${encodeURIComponent(tenantId)}/wallet-ledger`
      );
      if (res.ok && res.data?.workspace) {
        setDrilldown(res.data);
      } else {
        onNotice?.('Could not load workspace wallet ledger.');
      }
    } finally {
      setDrilldownLoading(false);
    }
  };

  const handleExportCsv = () => {
    const lines: string[] = [];
    if (subTab === 'orders') {
      lines.push(
        ['Order ID', 'Workspace', 'Vertical', 'Type', 'Plan/Pack', 'Original INR', 'Coupon', 'Discount INR', 'Paid INR', 'Status', 'Payment ID', 'Owner', 'Created At']
          .map(csvSafe)
          .join(',')
      );
      for (const o of orders) {
        lines.push(
          [
            o.orderId,
            o.workspaceName,
            o.vertical,
            labelOrderType(o.orderType),
            o.packId || o.planTier,
            o.originalAmountInr ?? o.amountInr,
            o.couponCode || '',
            o.discountInr || 0,
            o.amountInr,
            o.status,
            o.cfPaymentId || '',
            o.ownerEmailMasked,
            o.paidAt || o.createdAt,
          ]
            .map(csvSafe)
            .join(',')
        );
      }
    } else if (subTab === 'transactions') {
      lines.push(
        ['Date', 'Workspace', 'Scope', 'Type', 'Amount/Credits', 'Pack Price INR', 'Before', 'After', 'Category', 'Description', 'Performed By']
          .map(csvSafe)
          .join(',')
      );
      for (const tx of transactions) {
        lines.push(
          [
            tx.createdAt,
            tx.workspaceName,
            tx.walletScope,
            tx.type,
            tx.amount,
            tx.packPriceInr ?? '',
            tx.balanceBefore,
            tx.balanceAfter,
            tx.category,
            tx.description,
            tx.performedBy,
          ]
            .map(csvSafe)
            .join(',')
        );
      }
    } else {
      lines.push(
        ['Workspace', 'Vertical', 'Plan', 'Billing Status', 'INR Wallet', 'Pipo Pool', 'Branch Allocated', 'Pipo Used', 'Calling Credits']
          .map(csvSafe)
          .join(',')
      );
      for (const w of overview?.workspaceBalances || []) {
        lines.push(
          [
            w.name,
            w.vertical,
            w.planTier,
            w.billingStatus,
            w.inrWalletBalance,
            w.pipoUnallocatedCredits,
            w.pipoBranchAllocatedCredits,
            w.pipoUsedThisCycle,
            w.callingCredits,
          ]
            .map(csvSafe)
            .join(',')
        );
      }
    }

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tharo-hq-${subTab}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotice?.(`Exported ${subTab} CSV.`);
  };

  return (
    <div className="space-y-4">
      {/* Environment Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
              overview?.cashfree.environment === 'production'
                ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                : 'bg-amber-500/12 text-amber-800 dark:text-amber-300 border-amber-500/25'
            }`}
          >
            Cashfree: {overview?.cashfree.environment === 'production' ? 'LIVE PRODUCTION' : 'SANDBOX TEST'}
          </span>
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium border border-black/[0.08] dark:border-white/[0.12] bg-black/[0.02] dark:bg-white/[0.04]">
            Gemini: {overview?.gemini.model || 'gemini-3.1-flash-lite'}{' '}
            ({overview?.gemini.configured ? 'Connected' : 'Key Missing'})
          </span>
          <span className="text-[#5c6670] dark:text-[#9ca3af] tabular-nums">
            AI Cost ({daysWindow}d): {formatInr(overview?.gemini.costInrWindow || 0)} ({overview?.gemini.requestsWindow || 0} calls)
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center h-8 p-[3px] rounded-xl bg-black/[0.04] dark:bg-white/[0.06]">
            {([7, 30, 90] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDaysWindow(d)}
                className={`h-[26px] px-2.5 rounded-[9px] text-[12px] font-semibold tabular-nums transition-colors ${
                  daysWindow === d
                    ? 'bg-white dark:bg-[#23262f] text-[#111827] dark:text-white shadow-sm'
                    : 'text-[#5c6670] dark:text-[#9ca3af]'
                }`}
              >
                {d}d
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            className="h-8 px-3 rounded-xl border border-black/[0.1] dark:border-white/[0.12] text-[12px] font-semibold inline-flex items-center gap-1.5 hover:bg-black/[0.03] dark:hover:bg-white/[0.06]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="h-8 px-3 rounded-xl border border-black/[0.1] dark:border-white/[0.12] text-[12px] font-semibold inline-flex items-center gap-1.5 hover:bg-black/[0.03] dark:hover:bg-white/[0.06] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* 4 Financial KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-4">
          <div className="flex items-center justify-between text-[12px] text-[#5c6670] dark:text-[#9ca3af]">
            <span>Cashfree Collected ({daysWindow}d)</span>
            <CreditCard className="h-4 w-4" />
          </div>
          <div className="mt-2 text-[22px] font-semibold tabular-nums">
            {formatInr(overview?.revenue.windowTotalInr || 0)}
          </div>
          <div className="mt-1 text-[11px] text-[#5c6670] dark:text-[#9ca3af] tabular-nums">
            All-time: {formatInr(overview?.revenue.allTimeTotalInr || 0)}
          </div>
        </div>

        <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-4">
          <div className="flex items-center justify-between text-[12px] text-[#5c6670] dark:text-[#9ca3af]">
            <span>Subscriptions vs Top-Ups</span>
            <ArrowUpRight className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-2 text-[18px] font-semibold tabular-nums">
            {formatInr(overview?.revenue.windowSubscriptionsInr || 0)}
            <span className="text-[12px] font-normal text-[#5c6670] dark:text-[#9ca3af]">
              {' '}sub · {formatInr(overview?.revenue.windowAddonsInr || 0)} add-on
            </span>
          </div>
          <div className="mt-1 text-[11px] text-[#5c6670] dark:text-[#9ca3af] tabular-nums">
            Pending: {overview?.revenue.pendingOrdersCount || 0} · Failed: {overview?.revenue.failedOrdersCount || 0}
          </div>
        </div>

        <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-4">
          <div className="flex items-center justify-between text-[12px] text-[#5c6670] dark:text-[#9ca3af]">
            <span>Active Pipo Credit Liability</span>
            <Sparkles className="h-4 w-4 text-[#0f766e] dark:text-teal-400" />
          </div>
          <div className="mt-2 text-[22px] font-semibold tabular-nums">
            {(overview?.liabilities.totalPipoCredits || 0).toLocaleString('en-IN')} Cr
          </div>
          <div className="mt-1 text-[11px] text-[#5c6670] dark:text-[#9ca3af] tabular-nums">
            Pool {(overview?.liabilities.totalPipoUnallocatedCredits || 0).toLocaleString('en-IN')} · Branches {(overview?.liabilities.totalPipoBranchCredits || 0).toLocaleString('en-IN')}
          </div>
        </div>

        <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-4">
          <div className="flex items-center justify-between text-[12px] text-[#5c6670] dark:text-[#9ca3af]">
            <span>INR &amp; Calling Balances</span>
            <Wallet className="h-4 w-4" />
          </div>
          <div className="mt-2 text-[22px] font-semibold tabular-nums">
            {formatInr(overview?.liabilities.totalInrWalletLiability || 0)}
          </div>
          <div className="mt-1 text-[11px] text-[#5c6670] dark:text-[#9ca3af] tabular-nums">
            Calling Pool: {(overview?.liabilities.totalCallingCredits || 0).toLocaleString('en-IN')} Cr
          </div>
        </div>
      </div>

      {/* Sub-Tabs & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex items-center h-8 p-[3px] rounded-xl bg-black/[0.04] dark:bg-white/[0.06]">
          {(
            [
              { id: 'orders', label: `Cashfree Orders (${orders.length})` },
              { id: 'transactions', label: `Wallet Ledger (${transactions.length})` },
              { id: 'balances', label: `Workspace Balances (${overview?.workspaceBalances.length || 0})` },
              { id: 'coupons', label: 'Promo Coupons' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`h-[26px] px-3 rounded-[9px] text-[12px] font-semibold transition-colors ${
                subTab === t.id
                  ? 'bg-white dark:bg-[#23262f] text-[#111827] dark:text-white shadow-sm'
                  : 'text-[#5c6670] dark:text-[#9ca3af]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {subTab === 'orders' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 h-8 px-2.5 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#14161c]">
              <Search className="h-3.5 w-3.5 text-[#5c6670]" />
              <input
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Order ID, payment ID, workspace"
                className="w-44 bg-transparent text-[12px] outline-none"
              />
            </div>
            <select
              value={orderStatusFilter}
              onChange={(e) => setOrderStatusFilter(e.target.value)}
              className="h-8 px-2.5 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#14161c] text-[12px] font-medium"
            >
              <option value="all">All Statuses</option>
              <option value="paid">Paid</option>
              <option value="pending">Pending</option>
              <option value="failed">Failed</option>
            </select>
          </div>
        )}

        {subTab === 'transactions' && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={txScopeFilter}
              onChange={(e) => setTxScopeFilter(e.target.value)}
              className="h-8 px-2.5 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#14161c] text-[12px] font-medium"
            >
              <option value="all">All Wallets</option>
              <option value="pipo_credits">Pipo AI Credits</option>
              <option value="calling_credits">Calling Credits</option>
              <option value="inr">INR Wallet</option>
            </select>
            <select
              value={txTypeFilter}
              onChange={(e) => setTxTypeFilter(e.target.value)}
              className="h-8 px-2.5 rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#14161c] text-[12px] font-medium"
            >
              <option value="all">Credits &amp; Debits</option>
              <option value="credit">Credits Only</option>
              <option value="debit">Debits Only</option>
            </select>
          </div>
        )}
      </div>

      {/* Sub-Tab 4: SaaS Promo Coupons */}
      {subTab === 'coupons' && <HqCouponsTab onNotice={onNotice} />}

      {/* Table 1: Cashfree Checkout Orders */}
      {subTab === 'orders' && (
        <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="border-b border-black/[0.06] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.02] text-[#5c6670] dark:text-[#9ca3af]">
                  <th className="py-2.5 px-3 text-left font-semibold">Order</th>
                  <th className="py-2.5 px-3 text-left font-semibold">Workspace</th>
                  <th className="py-2.5 px-3 text-center font-semibold">Type</th>
                  <th className="py-2.5 px-3 text-center font-semibold">Coupon</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Amount</th>
                  <th className="py-2.5 px-3 text-center font-semibold">Status</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                {orders.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-[#5c6670] dark:text-[#9ca3af]">
                      {loading ? 'Loading Cashfree orders...' : 'No Cashfree orders recorded yet.'}
                    </td>
                  </tr>
                ) : (
                  orders.map((o) => (
                    <tr key={o._id} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02]">
                      <td className="py-2.5 px-3">
                        <div className="font-mono font-medium">{o.orderId}</div>
                        <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af]">
                          {o.cfPaymentId || 'Awaiting payment ID'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          disabled={!o.tenantId}
                          onClick={() => o.tenantId && void openWorkspaceDrilldown(o.tenantId)}
                          className="font-semibold text-left hover:underline disabled:no-underline"
                        >
                          {o.workspaceName}
                        </button>
                        <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af]">
                          {o.vertical} · {o.ownerEmailMasked}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className="px-2 py-0.5 rounded-md bg-black/[0.04] dark:bg-white/[0.06] text-[11px] font-medium">
                          {labelOrderType(o.orderType)}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        {o.couponCode ? (
                          <div>
                            <span className="px-2 py-0.5 rounded-md bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-mono text-[11px] font-semibold">
                              {o.couponCode}
                            </span>
                            {o.discountInr ? (
                              <div className="text-[10.5px] text-[#5c6670] dark:text-[#9ca3af] tabular-nums">
                                -{formatInr(o.discountInr)}
                              </div>
                            ) : null}
                          </div>
                        ) : (
                          <span className="text-[#9ca3af]">-</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold tabular-nums">
                        {formatInr(o.amountInr)}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase ${
                            o.status === 'paid'
                              ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                              : o.status === 'failed'
                              ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                              : 'bg-amber-500/12 text-amber-800 dark:text-amber-300'
                          }`}
                        >
                          {o.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right text-[11px] text-[#5c6670] dark:text-[#9ca3af] tabular-nums whitespace-nowrap">
                        {new Date(o.paidAt || o.createdAt).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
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
      )}

      {/* Table 2: Immutable Wallet Transactions */}
      {subTab === 'transactions' && (
        <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="border-b border-black/[0.06] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.02] text-[#5c6670] dark:text-[#9ca3af]">
                  <th className="py-2.5 px-3 text-left font-semibold">Workspace</th>
                  <th className="py-2.5 px-3 text-left font-semibold">Description</th>
                  <th className="py-2.5 px-3 text-center font-semibold">Wallet</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Delta</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Balance</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                {transactions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-[#5c6670] dark:text-[#9ca3af]">
                      {loading ? 'Loading wallet transactions...' : 'No wallet transactions found.'}
                    </td>
                  </tr>
                ) : (
                  transactions.map((tx) => (
                    <tr key={tx._id} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02]">
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() => void openWorkspaceDrilldown(tx.tenantId)}
                          className="font-semibold text-left hover:underline"
                        >
                          {tx.workspaceName}
                        </button>
                        <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af]">
                          {tx.category}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 max-w-[280px]">
                        <div className="truncate">{tx.description}</div>
                        {tx.packPriceInr ? (
                          <div className="text-[11px] text-emerald-700 dark:text-emerald-300 tabular-nums">
                            Pack Paid: {formatInr(tx.packPriceInr)}
                          </div>
                        ) : null}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className="px-2 py-0.5 rounded-md bg-black/[0.04] dark:bg-white/[0.06] text-[11px] font-medium">
                          {tx.walletScope === 'pipo_credits'
                            ? 'Pipo AI'
                            : tx.walletScope === 'calling_credits'
                            ? 'Calling'
                            : 'INR'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold tabular-nums">
                        <span
                          className={`inline-flex items-center gap-0.5 ${
                            tx.type === 'credit'
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          {tx.type === 'credit' ? (
                            <ArrowDownLeft className="h-3.5 w-3.5" />
                          ) : (
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          )}
                          {tx.walletScope === 'inr'
                            ? formatInr(tx.amount)
                            : `${tx.amount.toLocaleString('en-IN')} Cr`}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right text-[11px] text-[#5c6670] dark:text-[#9ca3af] tabular-nums">
                        {tx.balanceBefore.toLocaleString('en-IN')} → {tx.balanceAfter.toLocaleString('en-IN')}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[11px] text-[#5c6670] dark:text-[#9ca3af] tabular-nums whitespace-nowrap">
                        {new Date(tx.createdAt).toLocaleString('en-IN', {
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
      )}

      {/* Table 3: Per-Workspace Live Balances */}
      {subTab === 'balances' && (
        <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="border-b border-black/[0.06] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.02] text-[#5c6670] dark:text-[#9ca3af]">
                  <th className="py-2.5 px-3 text-left font-semibold">Workspace</th>
                  <th className="py-2.5 px-3 text-center font-semibold">Plan</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Pipo Pool</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Branch Alloc</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Calling Cr</th>
                  <th className="py-2.5 px-3 text-right font-semibold">INR Wallet</th>
                  <th className="py-2.5 px-3 text-center font-semibold">Ledger</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                {(overview?.workspaceBalances || []).map((w) => (
                  <tr key={w.tenantId} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02]">
                    <td className="py-2.5 px-3">
                      <div className="font-semibold">{w.name}</div>
                      <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af]">
                        {w.slug} · {w.vertical}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span className="px-2 py-0.5 rounded-md bg-black/[0.04] dark:bg-white/[0.06] text-[11px] font-semibold uppercase">
                        {w.planTier}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold tabular-nums">
                      {w.pipoUnallocatedCredits.toLocaleString('en-IN')} Cr
                    </td>
                    <td className="py-2.5 px-3 text-right text-[#5c6670] dark:text-[#9ca3af] tabular-nums">
                      {w.pipoBranchAllocatedCredits.toLocaleString('en-IN')} Cr
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      {w.callingCredits.toLocaleString('en-IN')} Cr
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      {formatInr(w.inrWalletBalance)}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <button
                        type="button"
                        onClick={() => void openWorkspaceDrilldown(w.tenantId)}
                        className="h-7 px-2.5 rounded-lg border border-black/[0.1] dark:border-white/[0.12] text-[11px] font-semibold hover:bg-black/[0.03] dark:hover:bg-white/[0.06]"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Workspace Wallet Drill-down Modal */}
      {(drilldownLoading || drilldown) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
          <div className="w-full max-w-2xl max-h-[85dvh] overflow-y-auto rounded-2xl border border-black/[0.1] dark:border-white/[0.12] bg-white dark:bg-[#14161c] p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-[15px] font-semibold">
                  {drilldown?.workspace.name || 'Loading Workspace...'}
                </h3>
                {drilldown && (
                  <p className="text-[12px] text-[#5c6670] dark:text-[#9ca3af]">
                    {drilldown.workspace.slug} · {drilldown.workspace.vertical} · Plan {drilldown.workspace.planTier.toUpperCase()}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDrilldown(null)}
                className="h-8 w-8 rounded-full inline-flex items-center justify-center hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {drilldownLoading ? (
              <div className="py-12 flex items-center justify-center text-[12px] text-[#5c6670]">
                <Loader2 className="h-4 w-4 animate-spin mr-2" /> Loading wallet ledger...
              </div>
            ) : (
              drilldown && (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="p-3 rounded-xl bg-black/[0.03] dark:bg-white/[0.04]">
                      <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af]">Pipo Pool</div>
                      <div className="text-[15px] font-semibold tabular-nums mt-0.5">
                        {drilldown.workspace.pipoCredits.unallocatedPool.toLocaleString('en-IN')} Cr
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-black/[0.03] dark:bg-white/[0.04]">
                      <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af]">Branches</div>
                      <div className="text-[15px] font-semibold tabular-nums mt-0.5">
                        {drilldown.workspace.pipoCredits.branchAllocatedTotal.toLocaleString('en-IN')} Cr
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-black/[0.03] dark:bg-white/[0.04]">
                      <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af]">INR Wallet</div>
                      <div className="text-[15px] font-semibold tabular-nums mt-0.5">
                        {formatInr(drilldown.workspace.inrWalletBalance)}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-black/[0.03] dark:bg-white/[0.04]">
                      <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af]">AI Cost (30d)</div>
                      <div className="text-[15px] font-semibold tabular-nums mt-0.5">
                        {formatInr(drilldown.workspace.aiCost30d.costInr || 0)}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <h4 className="text-[12px] font-semibold">Recent Cashfree Orders ({drilldown.orders.length})</h4>
                    {drilldown.orders.length === 0 ? (
                      <div className="text-[12px] text-[#5c6670] dark:text-[#9ca3af]">No Cashfree orders for this workspace yet.</div>
                    ) : (
                      <div className="space-y-1.5">
                        {drilldown.orders.slice(0, 10).map((o) => (
                          <div
                            key={o._id}
                            className="px-3 py-2 rounded-xl border border-black/[0.07] dark:border-white/[0.08] flex items-center justify-between gap-2 text-[12px]"
                          >
                            <div className="min-w-0">
                              <span className="font-mono font-medium">{o.orderId}</span> · {labelOrderType(o.orderType)}
                            </div>
                            <div className="flex items-center gap-2 shrink-0 tabular-nums">
                              <span className="font-semibold">{formatInr(o.amountInr)}</span>
                              <span className="uppercase text-[10.5px] font-semibold text-[#5c6670]">{o.status}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <h4 className="text-[12px] font-semibold">Recent Wallet Movements ({drilldown.transactions.length})</h4>
                    {drilldown.transactions.length === 0 ? (
                      <div className="text-[12px] text-[#5c6670] dark:text-[#9ca3af]">No wallet transactions yet.</div>
                    ) : (
                      <div className="space-y-1.5">
                        {drilldown.transactions.slice(0, 15).map((tx) => (
                          <div
                            key={tx._id}
                            className="px-3 py-2 rounded-xl border border-black/[0.07] dark:border-white/[0.08] flex items-center justify-between gap-2 text-[12px]"
                          >
                            <div className="min-w-0 truncate">
                              <span className="font-medium">{tx.description}</span>
                            </div>
                            <div
                              className={`font-semibold tabular-nums shrink-0 ${
                                tx.type === 'credit'
                                  ? 'text-emerald-700 dark:text-emerald-300'
                                  : 'text-rose-700 dark:text-rose-300'
                              }`}
                            >
                              {tx.type === 'credit' ? '+' : '-'}
                              {tx.walletScope === 'inr' ? formatInr(tx.amount) : `${tx.amount} Cr`}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}
