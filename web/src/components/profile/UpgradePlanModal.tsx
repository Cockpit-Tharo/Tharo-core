'use client';

import React, { useState } from 'react';
import {
  X,
  Check,
  Building2,
  Users,
  MessageSquare,
  Sparkles,
  Zap,
  ArrowRight,
  ShieldCheck,
  Star,
  CheckCircle2,
  Lock
} from 'lucide-react';
import { useBranch } from '@/context/BranchContext';
import { getAuthToken } from '@/lib/api';
import { runCashfreeAddonCheckout } from '@/lib/cashfreeClient';

interface UpgradePlanModalProps {
  isOpen: boolean;
  onClose: () => void;
  reason?: string;
}

export const UpgradePlanModal: React.FC<UpgradePlanModalProps> = ({
  isOpen,
  onClose,
  reason,
}) => {
  const { planTier, upgradeReason, simulateUpgrade, refreshBranches, activeVertical, terminology } = useBranch();
  const isSalon = activeVertical === 'salon';
  const effectiveReason =
    reason ||
    upgradeReason ||
    'Multi-branch operations, client retention packages, and chain analytics depend on your active Salon subscription tier.';
  const [isProcessing, setIsProcessing] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleUpgrade = async (plan: 'BASIC' | 'PRO' | 'ULTRA' | 'CUSTOM') => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsProcessing(true);
    try {
      const token = await getAuthToken();
      if (!token && process.env.NODE_ENV !== 'production') {
        await simulateUpgrade(plan);
        setSuccessMessage(`Switched to ${plan} Plan successfully.`);
        setTimeout(() => {
          setSuccessMessage(null);
          onClose();
        }, 1200);
        return;
      }

      const result = await runCashfreeAddonCheckout({
        orderType: 'plan_upgrade',
        planTier: plan.toLowerCase() as 'basic' | 'pro' | 'ultra' | 'custom',
      });

      if (result.status === 'cancelled') {
        setErrorMessage('Checkout cancelled — your current plan remains unchanged.');
        return;
      }
      if (result.status === 'pending') {
        setErrorMessage('Payment confirmation is still processing. Your plan will update automatically once verified.');
        return;
      }
      if (result.status === 'paid') {
        await refreshBranches();
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('salon-data-updated'));
        }
        setSuccessMessage(`Switched to ${plan} Plan via Cashfree successfully.`);
        setTimeout(() => {
          setSuccessMessage(null);
          onClose();
        }, 1400);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to process Cashfree plan upgrade.');
    } finally {
      setIsProcessing(false);
    }
  };

  const PLANS = [
    {
      id: 'BASIC',
      legacyId: 'STARTER',
      name: 'Basic',
      price: '₹2,499',
      billing: '/ month',
      highlight: false,
      branchLimit: 1,
      description: isSalon
        ? 'Solo salon studios running appointments, POS billing & cash shift closing.'
        : `Ideal for single-location ${terminology.orgLabel.toLowerCase()} practices.`,
      features: [
        '1 Primary Branch · 1 WhatsApp Number',
        'Up to 12 Staff Roster · 5 Login Seats',
        '1,000 Pipo AI Credits / month',
        'WhatsApp Broadcasts & Up to 4 Automation Workflows',
        'Appointments, Clients, Services & Waitlist',
        'GST POS Checkout, Split Pay & Cash Shift Z-Report',
      ],
      notIncluded: [
        'Multi-Branch Topology (2–15 Branches)',
        'Packages, Coupons & Gift Cards',
        'Period PDF Reports, Photo Vault & FEFO POs',
      ],
    },
    {
      id: 'PRO',
      legacyId: 'PRO',
      name: 'Pro',
      price: '₹4,999',
      billing: '/ month',
      highlight: true,
      branchLimit: 3,
      description: isSalon
        ? 'Multi-branch growth engine for up to 3 salons with retention & payroll.'
        : `Built for growing ${terminology.orgLabel.toLowerCase()} chains with up to 3 locations.`,
      features: [
        'Up to 3 Branches · 3 WhatsApp Numbers',
        'Up to 45 Staff Roster · 15 Login Seats',
        '2,500 Pipo AI Credits / month',
        'Packages, Coupons, Loyalty Tiers & Gift Cards',
        'FEFO Purchase Orders, Audits & Photo Vault',
        'Statutory Payroll (EPF/ESIC/PT) & Period Reports',
        'Unlimited Broadcasts & Up to 15 Automation Workflows',
      ],
      notIncluded: [
        'Consolidated "All Branches" HQ Analytics',
        'Inter-Branch FEFO Stock Transfers & Roaming Passes',
      ],
    },
    {
      id: 'ULTRA',
      legacyId: 'ENTERPRISE',
      name: 'Ultra',
      price: '₹9,999',
      billing: '/ month',
      highlight: false,
      branchLimit: 15,
      description: isSalon
        ? 'Full chain control for 4–15 salons with centralized HQ governance.'
        : `Complete multi-branch ${terminology.orgLabel.toLowerCase()} groups & franchise networks.`,
      features: [
        '4 to 15 Branches · 15 WhatsApp Numbers',
        'Unlimited Staff Roster · 50 Login Seats',
        '6,000 Pipo AI Credits + Branch Sub-Wallets',
        'Consolidated "All Branches" P&L & Reports',
        'Inter-Branch Stock Transfers & Package Roaming',
        'BYOK Custom AI Keys, Tally XML & Webhooks',
        'White-Label Booking Domain & IP Security Lock',
      ],
      notIncluded: [],
    },
    {
      id: 'CUSTOM',
      legacyId: 'CUSTOM',
      name: 'Custom Scale',
      price: '₹19,999',
      billing: '/ month',
      highlight: false,
      branchLimit: 50,
      description: isSalon
        ? 'Enterprise salon conglomerates (16–50+ branches) with dedicated SLAs.'
        : `High-volume enterprise ${terminology.orgLabel.toLowerCase()} networks.`,
      features: [
        'Up to 50+ Branches · 50 WhatsApp Numbers',
        'Unlimited Staff Roster · 250 Login Seats',
        '20,000 Pipo AI Credits / month',
        'All Ultra Governance, Transfers & Connectors',
        'Dedicated Rollout & SLA Priority Support',
      ],
      notIncluded: [],
    },
  ];

  return (
    <div className="fixed inset-0 z-70 flex items-center justify-center p-3 sm:p-4 md:p-6 bg-black/[0.16] dark:bg-black/[0.32] animate-in fade-in duration-200">
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl bg-white dark:bg-[#121215] rounded-3xl border border-slate-200/80 dark:border-white/10 shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-200"
      >
        {/* Modal Header */}
        <div className="relative px-6 py-5 border-b border-slate-100 dark:border-white/10 flex items-center justify-between bg-slate-50/70 dark:bg-[#14161c]">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#00a884] text-white flex items-center justify-center font-bold shadow-xs">
              <Zap className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-extrabold text-base sm:text-lg text-slate-900 dark:text-white leading-tight">
                  Upgrade Subscription Plan
                </h2>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700">
                  Branch Entitlement
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Unlock multi-branch management, branch-isolated records, and global branch switching.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8.5 h-8.5 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            aria-label="Close Upgrade Modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Reason Banner */}
        <div className="px-6 py-3 bg-amber-50 dark:bg-amber-950/30 border-b border-amber-200/60 dark:border-amber-800/60 flex items-center gap-2.5 text-xs text-amber-900 dark:text-amber-200">
          <Building2 className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <span className="font-medium">{effectiveReason}</span>
        </div>

        {/* Success / Error Alert */}
        {successMessage && (
          <div className="mx-6 mt-4 p-3 rounded-xl bg-emerald-500 text-white text-xs font-bold flex items-center gap-2 shadow-md animate-in fade-in">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}
        {errorMessage && (
          <div className="mx-6 mt-4 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-200 text-xs font-semibold flex items-center gap-2">
            <Lock className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Modal Body: Plans Side-by-Side Grid */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {PLANS.map((plan) => {
              const isCurrent = planTier === plan.id || planTier === plan.legacyId;
              const isHighlight = plan.highlight;

              return (
                <div
                  key={plan.id}
                  className={`relative rounded-2xl p-5 flex flex-col justify-between transition-all duration-200 ${
                    isHighlight
                      ? 'bg-white dark:bg-[#181b22] border-2 border-[#00a884] shadow-xl'
                      : 'bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 shadow-xs'
                  }`}
                >
                  {isHighlight && (
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#008069] dark:text-emerald-400 mb-1">
                      Most Popular (Up to 3 Branches)
                    </div>
                  )}

                  <div>
                    {/* Header */}
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                        {plan.name}
                      </h3>
                      {isCurrent && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                          Active Plan
                        </span>
                      )}
                    </div>

                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-4 min-h-[32px]">
                      {plan.description}
                    </p>

                    {/* Price */}
                    <div className="flex items-baseline gap-1 mb-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                        {plan.price}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                        {plan.billing}
                      </span>
                    </div>

                    {/* Key Branch Quota */}
                    <div className="mb-4 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between text-xs">
                      <span className="text-slate-600 dark:text-slate-400 font-medium">Branch Limit:</span>
                      <span className="font-extrabold text-[#008069] dark:text-emerald-400">
                        {plan.branchLimit === 1 ? '1 Primary Branch' : `Up to ${plan.branchLimit} Branches`}
                      </span>
                    </div>

                    {/* Features List */}
                    <div className="space-y-2 mb-6 text-xs">
                      {plan.features.map((feature, idx) => (
                        <div key={idx} className="flex items-start gap-2 text-slate-700 dark:text-slate-200">
                          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                          <span className="text-[11px] leading-tight">{feature}</span>
                        </div>
                      ))}
                      {plan.notIncluded.map((notInc, idx) => (
                        <div key={idx} className="flex items-start gap-2 text-slate-400 dark:text-slate-500">
                          <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-300 dark:text-slate-600" />
                          <span className="text-[11px] leading-tight line-through opacity-70">{notInc}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Action Button */}
                  <div>
                    {isCurrent ? (
                      <button
                        disabled
                        className="w-full py-2.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-400 font-bold text-xs cursor-not-allowed"
                      >
                        Current Plan
                      </button>
                    ) : (
                      <button
                        onClick={() => handleUpgrade(plan.id as 'BASIC' | 'PRO' | 'ULTRA' | 'CUSTOM')}
                        disabled={isProcessing}
                        className={`w-full py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer shadow-xs ${
                          isHighlight
                            ? 'bg-[#00a884] hover:bg-[#008f70] text-white'
                            : 'bg-slate-900 hover:bg-slate-800 text-white dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100'
                        }`}
                      >
                        <span>Switch to {plan.name}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>16+ Branches? Custom Enterprise starts at ₹19,999/mo · 18% GST Applicable · Cashfree Checkout</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 font-semibold transition cursor-pointer text-xs"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

