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

interface UpgradePlanModalProps {
  isOpen: boolean;
  onClose: () => void;
  reason?: string;
}

export const UpgradePlanModal: React.FC<UpgradePlanModalProps> = ({
  isOpen,
  onClose,
  reason = 'Multi-branch management and branch switching require an eligible subscription tier (Pro or Enterprise).'
}) => {
  const { planTier, simulateUpgrade, activeVertical, terminology } = useBranch();
  const isSalon = activeVertical === 'salon';
  const [selectedPlan, setSelectedPlan] = useState<'PRO' | 'ENTERPRISE'>('PRO');
  const [isProcessing, setIsProcessing] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleUpgrade = async (plan: 'PRO' | 'ENTERPRISE') => {
    setErrorMessage(null);
    if (process.env.NODE_ENV === 'production') {
      setErrorMessage(
        'Direct one-click plan upgrades are disabled in production. Complete Razorpay or Cashfree subscription checkout from Settings → Billing.'
      );
      return;
    }
    setIsProcessing(true);
    try {
      await simulateUpgrade(plan);
      setSuccessMessage(`Successfully upgraded to ${plan} Plan! Multi-branch features unlocked.`);
      setTimeout(() => {
        setSuccessMessage(null);
        onClose();
      }, 1800);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to process plan upgrade.');
    } finally {
      setIsProcessing(false);
    }
  };

  const PLANS = [
    {
      id: 'STARTER',
      name: 'Starter Plan',
      price: '₹2,499',
      billing: '/ month',
      badge: 'Current Basic',
      highlight: false,
      branchLimit: 1,
      description: isSalon
        ? 'Ideal for boutique salons & single-location studios.'
        : `Ideal for single-location ${terminology.orgLabel.toLowerCase()} practices.`,
      features: [
        `1 Primary ${terminology.orgLabel} Branch (Solo)`,
        '3 Staff Seats Included',
        `1,500 Active ${terminology.customerLabelPlural}`,
        'Single WhatsApp Business Number',
        isSalon
          ? 'Standard Salon POS, Schedule & Client CRM'
          : `Standard ${terminology.orgLabel} Operations & Billing`,
        'Standard Email Support'
      ],
      notIncluded: [
        'Multi-Branch Routing & Topology',
        'Global Branch Switcher Context',
        'Branch-Wise Financial & Record Isolation'
      ]
    },
    {
      id: 'PRO',
      name: 'Pro Flagship',
      price: '₹4,999',
      billing: '/ month',
      badge: 'RECOMMENDED FOR MULTI-BRANCH',
      highlight: true,
      branchLimit: 3,
      description: isSalon
        ? 'Built for growing salon & wellness chains with up to 3 locations.'
        : `Built for growing ${terminology.orgLabel.toLowerCase()} chains with up to 3 locations.`,
      features: [
        `Up to 3 Active ${terminology.orgLabel} Branches`,
        'Global Branch Switcher in Top Navigation',
        `6 ${terminology.staffLabelPlural} Seats Included`,
        `10,000 Active ${terminology.customerLabelPlural}`,
        'Multi-Number WABA Routing (Up to 3 numbers)',
        `Branch-Scoped ${terminology.customerLabel} Records & Invoices`,
        'Instant <5s Meta Lead Sync & CTWA Bot',
        'Priority Workspace SLA (12×7)'
      ],
      notIncluded: []
    },
    {
      id: 'ENTERPRISE',
      name: 'Enterprise Network',
      price: '₹19,999',
      billing: '/ month',
      badge: 'ENTERPRISE NETWORKS',
      highlight: false,
      branchLimit: 15,
      description: isSalon
        ? 'Complete multi-branch salon groups, academy chains & franchise networks.'
        : `Complete multi-branch ${terminology.orgLabel.toLowerCase()} groups & franchise networks.`,
      features: [
        `Up to 15 ${terminology.orgLabel} Branches (Expandable)`,
        `Unlimited Staff & ${terminology.staffLabel} Seats`,
        `Unlimited ${terminology.customerLabelPlural} & Inquiries`,
        'Dedicated WABA Lines per Department & Branch',
        'Central HQ Consolidated Analytics & P&L',
        'Custom Enterprise & ERP Connectors',
        'Enterprise Single Sign-On (SSO / SAML)',
        '24×7 Dedicated Technical Account Lead'
      ],
      notIncluded: []
    }
  ];

  return (
    <div className="fixed inset-0 z-70 flex items-center justify-center p-3 sm:p-4 md:p-6 bg-black/[0.16] dark:bg-black/[0.32] animate-in fade-in duration-200">
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl bg-white dark:bg-[#121215] rounded-3xl border border-slate-200/80 dark:border-white/10 shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-200"
      >
        {/* Modal Header */}
        <div className="relative px-6 py-5 border-b border-slate-100 dark:border-white/10 flex items-center justify-between bg-gradient-to-r from-emerald-50/60 via-white to-amber-50/40 dark:from-emerald-950/20 dark:via-[#121215] dark:to-zinc-900/40">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#008069] to-[#005c4b] text-white flex items-center justify-center font-bold shadow-xs">
              <Zap className="w-5 h-5 text-emerald-300" />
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
          <span className="font-medium">{reason}</span>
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

        {/* Modal Body: 3 Plans Side-by-Side Grid */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {PLANS.map((plan) => {
              const isCurrent = planTier === plan.id;
              const isHighlight = plan.highlight;

              return (
                <div
                  key={plan.id}
                  className={`relative rounded-2xl p-5 flex flex-col justify-between transition-all duration-200 ${
                    isHighlight
                      ? 'bg-gradient-to-b from-emerald-50/40 via-white to-emerald-50/20 dark:from-emerald-950/30 dark:via-[#0f172a] dark:to-slate-900 border-2 border-emerald-500 dark:border-emerald-500 shadow-xl scale-[1.02]'
                      : 'bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 shadow-xs'
                  }`}
                >
                  {isHighlight && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-gradient-to-r from-emerald-600 to-[#008069] text-white text-[10px] font-extrabold uppercase px-3 py-0.5 rounded-full shadow-xs tracking-wider">
                      Flagship Multi-Branch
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
                        onClick={() => handleUpgrade(plan.id as 'PRO' | 'ENTERPRISE')}
                        disabled={isProcessing}
                        className={`w-full py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer shadow-xs ${
                          isHighlight
                            ? 'bg-[#008069] hover:bg-[#006a56] text-white hover:scale-[1.02] active:scale-[0.98]'
                            : 'bg-slate-900 hover:bg-slate-800 text-white dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100'
                        }`}
                      >
                        <span>Upgrade to {plan.name.replace(' Flagship', '').replace(' Network', '')}</span>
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
            <span>18% GST Applicable • Instant Activation • Razorpay UPI Autopay / e-NACH Supported</span>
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

