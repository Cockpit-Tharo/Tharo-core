'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  ExternalLink,
  Home,
  Loader2,
  MessageSquare,
  Scissors,
  ShieldAlert,
  Stethoscope,
} from 'lucide-react';
import { apiClient, getAuthToken, storeAuthSession } from '@/lib/api';
import { openCashfreeCheckout } from '@/lib/cashfreeClient';

interface VerticalPlanCard {
  id: string;
  label: string;
  tagline: string;
  priceInr: number | null;
  billingUnit: 'month' | 'event' | 'seat' | 'custom';
  popular?: boolean;
  ctaLabel: string;
  highlights: string[];
  limits: {
    branches?: number | string;
    whatsappNumbers?: number | string;
    seats?: number | string;
    pipoCredits?: number | string;
  };
}

interface VerticalCatalog {
  vertical: string;
  displayName: string;
  shortName: string;
  launchStatus: 'live' | 'coming_soon';
  headline: string;
  plans: VerticalPlanCard[];
}

const DEFAULT_SALON_CATALOG: VerticalCatalog = {
  vertical: 'salon',
  displayName: 'Salon & Luxury Spa OS',
  shortName: 'Salon & Spa',
  launchStatus: 'live',
  headline: 'Self-serve launch with 0% Meta message markup.',
  plans: [
    {
      id: 'basic',
      label: 'Basic',
      tagline: 'Single-location salons and boutique studios.',
      priceInr: 2499,
      billingUnit: 'month',
      ctaLabel: 'Start Basic',
      highlights: [
        '1 Salon Branch & 1 Official WhatsApp Number',
        'Up to 5 Dashboard Seats & 12 Stylists/Staff',
        'Chair Calendar, POS Billing & Automated Reminders',
        '1,000 Monthly Pipo AI Credits & 0% Meta Markup',
      ],
      limits: { branches: 1, seats: 5, pipoCredits: 1000 },
    },
    {
      id: 'pro',
      label: 'Pro',
      tagline: 'Growing 2 to 3 branch chains and flagship studios.',
      priceInr: 4999,
      billingUnit: 'month',
      popular: true,
      ctaLabel: 'Start Pro',
      highlights: [
        'Up to 3 Salon Branches & 3 WhatsApp Numbers',
        '15 Dashboard Seats & 45 Stylists/Staff',
        'Packages, Gift Cards, Broadcasts & Pipo Voice AI',
        '2,500 Monthly Pipo AI Credits & Period PDF Reports',
      ],
      limits: { branches: 3, seats: 15, pipoCredits: 2500 },
    },
    {
      id: 'ultra',
      label: 'Ultra',
      tagline: 'Multi-branch chains, franchises, and central HQ control.',
      priceInr: 9999,
      billingUnit: 'month',
      ctaLabel: 'Start Ultra',
      highlights: [
        '4 to 15 Branches & up to 15 WhatsApp Numbers',
        '50 Dashboard Seats & Unlimited Stylists/Staff',
        'Cross-Branch Package Roaming & Stock Transfers',
        '6,000 Monthly Pipo AI Credits & ERP/CAPI Connectors',
      ],
      limits: { branches: '4-15', seats: 50, pipoCredits: 6000 },
    },
    {
      id: 'custom',
      label: 'Custom',
      tagline: 'National salon groups with custom ERP connectors.',
      priceInr: null,
      billingUnit: 'custom',
      ctaLabel: 'Talk to Sales',
      highlights: [
        '16+ Branches & Dedicated Multi-Region Architecture',
        'Custom ERP, Tally & Franchise Royalty Sync',
        'Dedicated Implementation & SLA Guarantee',
        'Custom WhatsApp Limits & Enterprise Pipo Quotas',
      ],
      limits: { branches: '16+', seats: 'Custom', pipoCredits: 'Custom' },
    },
  ],
};

const OTHER_VERTICALS = [
  { id: 'salon', label: 'Salon & Spa OS', icon: Scissors, note: 'Live self-serve' },
  { id: 'wedding', label: 'Wedding & Events OS', icon: Calendar, note: 'Private rollout' },
  { id: 'dental', label: 'Dental & Clinic OS', icon: Stethoscope, note: 'Private rollout' },
  { id: 'broker_os', label: 'Real Estate Broker OS', icon: Home, note: 'Private rollout' },
  { id: 'developer_os', label: 'Real Estate Developer OS', icon: Building2, note: 'Private rollout' },
] as const;

const WEBSITE_QUIZ_URL =
  (process.env.NEXT_PUBLIC_WEBSITE_URL || 'https://tharo.tech').replace(/\/$/, '') +
  '/onboarding?vertical=salon&locked=1';

function OnboardingContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnedOrderId = searchParams.get('orderId') || '';
  const couponParam = (searchParams.get('coupon') || '').trim().toUpperCase();

  const [workspaceName, setWorkspaceName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [vertical, setVertical] = useState<string>('salon');
  const [planTier, setPlanTier] = useState<string>('pro');
  const [showIndustryPicker, setShowIndustryPicker] = useState(false);

  const [pendingCouponCode, setPendingCouponCode] = useState<string>('');
  const [couponOpen, setCouponOpen] = useState(false);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    originalAmountInr: number;
    discountInr: number;
    finalAmountInr: number;
    isFreeCouponActivation: boolean;
  } | null>(null);
  const [couponValidating, setCouponValidating] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [catalogs, setCatalogs] = useState<VerticalCatalog[]>([DEFAULT_SALON_CATALOG]);
  const [cashfreeConfigured, setCashfreeConfigured] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [leadConfirmed, setLeadConfirmed] = useState(false);
  const [checkoutOrder, setCheckoutOrder] = useState<{
    orderId: string;
    checkoutUrl: string;
    amountInr: number;
    redirectUrl?: string;
    status?: string;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (typeof window !== 'undefined' && couponParam) {
        window.sessionStorage.setItem('tharo_pending_coupon', couponParam);
        setPendingCouponCode(couponParam);
        setCouponInput(couponParam);
        setCouponOpen(true);
      } else if (typeof window !== 'undefined') {
        const stored = (window.sessionStorage.getItem('tharo_pending_coupon') || '').trim().toUpperCase();
        if (stored) {
          setPendingCouponCode(stored);
          setCouponInput(stored);
          setCouponOpen(true);
        }
      }
      const token = await getAuthToken();
      if (!token && !cancelled) {
        const activeCoupon =
          couponParam ||
          (typeof window !== 'undefined' ? window.sessionStorage.getItem('tharo_pending_coupon') || '' : '');
        const nextUrl = activeCoupon
          ? `/onboarding?coupon=${encodeURIComponent(activeCoupon)}`
          : '/onboarding';
        router.replace(`/login?next=${encodeURIComponent(nextUrl)}`);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router, couponParam]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiClient<{
          allVerticals?: VerticalCatalog[];
          cashfreeConfigured?: boolean;
        }>('/api/saas/plans');
        if (!active) return;
        if (Array.isArray(res?.allVerticals) && res.allVerticals.length > 0) {
          setCatalogs(res.allVerticals);
        }
        if (typeof res?.cashfreeConfigured === 'boolean') {
          setCashfreeConfigured(res.cashfreeConfigured);
        }
      } catch {
        // Keep clean defaults
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!returnedOrderId) return;
    let active = true;
    const poll = async () => {
      try {
        const res = await apiClient(
          `/api/saas/checkout/${encodeURIComponent(returnedOrderId)}/status`
        );
        if (!active) return;
        if (res?.status === 'paid' && res?.workspace?.tenantId) {
          const switched = await apiClient('/api/auth/switch-workspace', {
            method: 'POST',
            body: JSON.stringify({ tenantId: res.workspace.tenantId }),
          });
          if (switched?.accessToken) {
            storeAuthSession({
              accessToken: switched.accessToken,
              user: switched.user,
              tenant: { id: res.workspace.tenantId },
            });
          }
          const targetHost = res.workspace.hostUrl;
          if (
            targetHost &&
            typeof window !== 'undefined' &&
            !targetHost.includes(window.location.host)
          ) {
            window.location.href = `${targetHost.replace(/\/+$/, '')}/?openSettings=whatsapp`;
          } else {
            router.replace('/');
          }
        } else {
          setCheckoutOrder({
            orderId: res.orderId,
            checkoutUrl: '',
            amountInr: res.amountInr || 4999,
            status: res.status || 'pending',
          });
        }
      } catch (err: unknown) {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to check order status.');
        }
      }
    };
    void poll();
    const timer = setInterval(poll, 3500);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [returnedOrderId, router]);

  const activeCatalog = catalogs.find((c) => c.vertical === vertical) || DEFAULT_SALON_CATALOG;
  const isComingSoon = activeCatalog.launchStatus === 'coming_soon' || vertical !== 'salon';
  const selectedPlan =
    activeCatalog.plans.find((p) => p.id === planTier) || activeCatalog.plans[0];
  const isSalesOnly = isComingSoon || selectedPlan?.priceInr === null;

  const validateCouponCode = async (rawCode: string, targetVertical: string, targetPlan: string) => {
    const clean = rawCode.trim().replace(/\s+/g, '').toUpperCase();
    if (!clean) {
      setAppliedCoupon(null);
      setCouponError(null);
      return;
    }
    setCouponValidating(true);
    setCouponError(null);
    try {
      const res = await apiClient<{
        success: boolean;
        valid: boolean;
        coupon?: {
          code: string;
          originalAmountInr: number;
          discountInr: number;
          finalAmountInr: number;
          isFreeCouponActivation: boolean;
        };
        error?: string;
      }>('/api/saas/coupons/validate', {
        method: 'POST',
        body: JSON.stringify({
          code: clean,
          orderType: 'new_workspace',
          vertical: targetVertical,
          planTier: targetPlan,
        }),
      });
      if (res?.coupon) {
        setAppliedCoupon(res.coupon);
        setCouponInput(res.coupon.code);
        setPendingCouponCode(res.coupon.code);
        if (typeof window !== 'undefined') {
          window.sessionStorage.setItem('tharo_pending_coupon', res.coupon.code);
        }
      }
    } catch (err: unknown) {
      setAppliedCoupon(null);
      setCouponError(err instanceof Error ? err.message : 'Coupon code could not be applied.');
    } finally {
      setCouponValidating(false);
    }
  };

  useEffect(() => {
    if (!pendingCouponCode || isSalesOnly) return;
    let active = true;
    (async () => {
      const token = await getAuthToken();
      if (!token || !active) return;
      await validateCouponCode(pendingCouponCode, vertical, planTier);
    })();
    return () => {
      active = false;
    };
  }, [pendingCouponCode, isSalesOnly, vertical, planTier]);

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput('');
    setPendingCouponCode('');
    setCouponError(null);
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem('tharo_pending_coupon');
    }
  };

  const handleRequestSalesOrFallback = async (
    source: 'waitlist' | 'custom_quote' | 'billing_fallback'
  ) => {
    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      await apiClient('/api/public/website-leads', {
        method: 'POST',
        body: JSON.stringify({
          source,
          businessName: workspaceName.trim() || undefined,
          phone: contactPhone.trim() || undefined,
          vertical,
          recommendedPlanId: planTier,
          message: `Onboarding request from ${workspaceName.trim() || 'workspace'} for ${vertical} (${planTier}).`,
        }),
      });
      setLeadConfirmed(true);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit request.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceName.trim() || isSubmitting) return;

    if (isSalesOnly) {
      await handleRequestSalesOrFallback(isComingSoon ? 'waitlist' : 'custom_quote');
      return;
    }

    if (!isSalesOnly && !acceptedTerms) {
      setErrorMsg('Please accept the Terms of Service, Privacy Policy, and Refunds Policy to continue.');
      return;
    }

    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      const res = await apiClient<{
        freeActivation?: boolean;
        orderId: string;
        paymentSessionId?: string;
        environment?: 'sandbox' | 'production';
        simulated?: boolean;
        checkoutUrl?: string;
        amountInr: number;
        redirectUrl?: string;
      }>('/api/saas/checkout', {
        method: 'POST',
        body: JSON.stringify({
          workspaceName: workspaceName.trim(),
          vertical,
          planTier,
          ...(appliedCoupon ? { couponCode: appliedCoupon.code } : {}),
          termsAccepted: true,
          termsVersion: '2027-01-02',
          returnUrl:
            typeof window !== 'undefined' ? `${window.location.origin}/onboarding` : undefined,
        }),
      });
      setCheckoutOrder({
        orderId: res.orderId,
        checkoutUrl: res.checkoutUrl || '',
        amountInr: res.amountInr,
        redirectUrl: res.redirectUrl,
        status: res.freeActivation ? 'paid' : 'pending',
      });

      if (res.freeActivation) {
        if (typeof window !== 'undefined') {
          window.sessionStorage.removeItem('tharo_pending_coupon');
        }
        router.replace(`/onboarding?orderId=${encodeURIComponent(res.orderId)}`);
        return;
      }

      if (res.simulated) {
        await apiClient(`/api/saas/checkout/${encodeURIComponent(res.orderId)}/dev-complete`, {
          method: 'POST',
        });
        router.replace(`/onboarding?orderId=${encodeURIComponent(res.orderId)}`);
        return;
      }

      if (res.paymentSessionId) {
        const outcome = await openCashfreeCheckout({
          paymentSessionId: res.paymentSessionId,
          environment: res.environment || 'sandbox',
          redirectTarget: '_modal',
        });
        if (outcome.outcome === 'error') {
          setErrorMsg(outcome.message);
          return;
        }
        if (outcome.outcome === 'dismissed') {
          setErrorMsg('Checkout window closed before payment completed. Click Pay to try again.');
          return;
        }
        if (outcome.outcome === 'completed') {
          router.replace(`/onboarding?orderId=${encodeURIComponent(res.orderId)}`);
          return;
        }
      } else if (
        res.checkoutUrl &&
        typeof window !== 'undefined' &&
        !res.checkoutUrl.includes(window.location.pathname)
      ) {
        window.location.href = res.checkoutUrl;
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to initiate Cashfree checkout.';
      if (
        message.toLowerCase().includes('not configured') ||
        message.toLowerCase().includes('unconfigured')
      ) {
        setCashfreeConfigured(false);
      }
      setErrorMsg(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const highlights =
    selectedPlan?.highlights && selectedPlan.highlights.length > 0
      ? selectedPlan.highlights
      : DEFAULT_SALON_CATALOG.plans.find((p) => p.id === selectedPlan?.id)?.highlights || [];

  return (
    <main className="fixed inset-0 h-[100dvh] w-full overflow-y-auto bg-[#f7f6ec] dark:bg-[#0b0d10] text-[#161616] dark:text-[#f4f5f7]">
      <div className="mx-auto w-full max-w-[960px] px-4 sm:px-6 py-8 sm:py-12 space-y-6">
        {/* Clean Top Navigation & Stepper */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-5 text-[12px]">
            <span className="font-semibold tracking-tight text-[14px] text-[#0d3b2e] dark:text-[#e2d8ff]">
              Tharo.tech
            </span>
            <nav aria-label="Onboarding progress" className="hidden sm:flex items-center gap-2.5 text-[#6b7280] dark:text-[#9ca3af]">
              <span className="inline-flex items-center gap-1 text-[#0d3b2e] dark:text-emerald-400 font-medium">
                <Check className="w-3.5 h-3.5" />
                Account
              </span>
              <span className="w-6 h-px bg-black/15 dark:bg-white/15" />
              <span className="font-semibold text-[#161616] dark:text-white">02 Plan &amp; Pay</span>
              <span className="w-6 h-px bg-black/15 dark:bg-white/15" />
              <span>03 WhatsApp</span>
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={WEBSITE_QUIZ_URL}
              className="h-8 px-3 rounded-lg border border-black/[0.1] dark:border-white/[0.12] text-[12px] font-medium text-[#464642] dark:text-[#d1d5db] hover:bg-black/[0.03] dark:hover:bg-white/[0.05] inline-flex items-center gap-1.5 transition"
            >
              <span>Help me choose</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <Link
              href="/"
              className="h-8 px-3 rounded-lg border border-black/[0.1] dark:border-white/[0.12] text-[12px] font-medium text-[#464642] dark:text-[#d1d5db] hover:bg-black/[0.03] dark:hover:bg-white/[0.05] inline-flex items-center gap-1.5 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </Link>
          </div>
        </header>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-amber-500/30 bg-amber-50 dark:bg-amber-950/35 px-4 py-3 text-[13px] text-amber-900 dark:text-amber-200 flex items-center gap-2.5"
          >
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {leadConfirmed ? (
          <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#14171d] p-7 sm:p-8 max-w-[560px] mx-auto space-y-4">
            <div className="flex items-center gap-2.5 text-[16px] font-semibold text-[#0d3b2e] dark:text-emerald-300">
              <CheckCircle2 className="w-5 h-5" />
              <span>Setup request received</span>
            </div>
            <p className="text-[13px] text-[#5a5a58] dark:text-[#9ca3af] leading-relaxed">
              We saved your onboarding details for <strong className="text-[#161616] dark:text-white">{workspaceName}</strong> ({activeCatalog.displayName}). Our team will reach out shortly to activate your workspace.
            </p>
            <Link
              href="/"
              className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[#0d3b2e] dark:bg-white text-[#f7f6ec] dark:text-[#111827] text-[13px] font-semibold"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Return to workspace</span>
            </Link>
          </div>
        ) : returnedOrderId ? (
          <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#14171d] p-8 max-w-[520px] mx-auto text-center space-y-3">
            <Loader2 className="w-6 h-6 animate-spin mx-auto text-[#0d3b2e] dark:text-white" />
            <h1 className="text-[18px] font-semibold">Confirming Cashfree payment</h1>
            <p className="text-[13px] text-[#5a5a58] dark:text-[#9ca3af] leading-relaxed">
              Verifying order <span className="font-mono">{returnedOrderId}</span> ({checkoutOrder?.status || 'pending'}). Your workspace opens automatically once confirmation completes.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.65fr)] gap-5 items-start">
            {/* Left Column: Clean Configuration Card */}
            <form
              id="app-onboarding-form"
              onSubmit={handleCheckout}
              className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#13161c] p-6 sm:p-7 space-y-6 shadow-[0_14px_38px_rgba(0,0,0,0.04)]"
            >
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#6b7280] dark:text-[#9ca3af]">
                  Step 2 of 3
                </p>
                <h1 className="mt-1 text-[24px] font-semibold tracking-[-0.02em] leading-tight">
                  Create your {activeCatalog.shortName} workspace
                </h1>
                <p className="mt-1.5 text-[13px] text-[#5a5a58] dark:text-[#9ca3af]">
                  Name your business and choose the plan that fits your team.
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="ws-name"
                  className="block text-[12px] font-semibold text-[#2b2b29] dark:text-[#d1d5db]"
                >
                  Business name
                </label>
                <input
                  id="ws-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={workspaceName}
                  onChange={(e) => setWorkspaceName(e.target.value)}
                  placeholder="Aura Luxury Salon"
                  className="w-full h-11 px-3.5 rounded-xl border border-black/[0.14] dark:border-white/[0.14] bg-white dark:bg-[#191d25] text-[14px] outline-none focus:border-[#0d3b2e] dark:focus:border-white/40 transition"
                />
              </div>

              {/* Clean Salon Plans (or Coming Soon notice if another industry is picked) */}
              {!isComingSoon ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-semibold text-[#2b2b29] dark:text-[#d1d5db]">
                      Select {activeCatalog.shortName} plan
                    </span>
                    <span className="text-[11.5px] text-[#6b7280] dark:text-[#9ca3af]">
                      0% Meta message markup
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {activeCatalog.plans.map((p) => {
                      const active = selectedPlan?.id === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setPlanTier(p.id)}
                          className={`text-left rounded-xl border p-4 transition cursor-pointer flex flex-col gap-1.5 ${
                            active
                              ? 'border-[#0d3b2e] dark:border-white bg-[#f4f7f5] dark:bg-white/[0.06]'
                              : 'border-black/[0.1] dark:border-white/[0.1] bg-white dark:bg-[#171a22] hover:border-black/25 dark:hover:border-white/25'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[14px] font-semibold">{p.label}</span>
                            {p.popular && (
                              <span className="text-[11px] font-semibold text-[#0d3b2e] dark:text-emerald-300">
                                Popular
                              </span>
                            )}
                          </div>
                          <div className="text-[20px] font-semibold tabular-nums tracking-tight">
                            {p.priceInr !== null ? (
                              <>
                                ₹{p.priceInr.toLocaleString('en-IN')}
                                <span className="text-[12px] font-normal text-[#5a5a58] dark:text-[#9ca3af]">
                                  /{p.billingUnit}
                                </span>
                              </>
                            ) : (
                              <span className="text-[16px]">Custom quote</span>
                            )}
                          </div>
                          <p className="text-[12px] text-[#5a5a58] dark:text-[#9ca3af] leading-snug">
                            {p.tagline}
                          </p>
                          <div className="pt-1 text-[11.5px] text-[#6b7280] dark:text-[#9ca3af] tabular-nums">
                            {p.limits.branches} branch · {p.limits.seats} seats · {p.limits.pipoCredits} AI Cr
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-black/[0.09] dark:border-white/[0.1] bg-[#faf9f3] dark:bg-[#181b23] p-4 space-y-3">
                  <div>
                    <div className="text-[14px] font-semibold">{activeCatalog.displayName}</div>
                    <p className="mt-1 text-[12.5px] text-[#5a5a58] dark:text-[#9ca3af] leading-relaxed">
                      This vertical is configured directly by our onboarding team. Share your phone number and we will set up your workspace.
                    </p>
                  </div>
                  <input
                    type="tel"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="WhatsApp / phone number (optional)"
                    className="w-full h-10 px-3 rounded-xl border border-black/[0.12] dark:border-white/[0.14] bg-white dark:bg-[#13161c] text-[13px] outline-none"
                  />
                </div>
              )}

              {!isSalesOnly && !cashfreeConfigured && (
                <div className="rounded-xl border border-black/[0.09] dark:border-white/[0.1] bg-[#faf9f3] dark:bg-[#181b23] p-4 space-y-2.5">
                  <div className="text-[13px] font-semibold">Priority Activation</div>
                  <p className="text-[12px] text-[#5a5a58] dark:text-[#9ca3af]">
                    Online checkout is finalizing setup. Leave your number to request activation for <strong>{selectedPlan.label}</strong>.
                  </p>
                  <input
                    type="tel"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="WhatsApp number (optional)"
                    className="w-full h-10 px-3 rounded-xl border border-black/[0.12] dark:border-white/[0.14] bg-white dark:bg-[#13161c] text-[13px] outline-none"
                  />
                </div>
              )}

              {/* Quiet collapsible industry switcher (keeps Salon onboarding super clean) */}
              <div className="pt-2 border-t border-black/[0.07] dark:border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setShowIndustryPicker((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#5a5a58] dark:text-[#9ca3af] hover:text-[#161616] dark:hover:text-white cursor-pointer"
                >
                  <span>Looking for another industry?</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${showIndustryPicker ? 'rotate-180' : ''}`}
                  />
                </button>
                {showIndustryPicker && (
                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {OTHER_VERTICALS.map((v) => {
                      const Icon = v.icon;
                      const selected = vertical === v.id;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => {
                            setVertical(v.id);
                            const matched = catalogs.find((c) => c.vertical === v.id);
                            if (matched?.plans?.[0]?.id) {
                              setPlanTier(matched.plans.find((p) => p.popular)?.id || matched.plans[0].id);
                            }
                            setLeadConfirmed(false);
                            setErrorMsg(null);
                          }}
                          className={`text-left rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 cursor-pointer transition ${
                            selected
                              ? 'border-[#0d3b2e] dark:border-white bg-[#f4f7f5] dark:bg-white/[0.06]'
                              : 'border-black/[0.09] dark:border-white/[0.1] hover:border-black/25 dark:hover:border-white/25'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2 text-[12.5px] font-medium">
                            <Icon className="w-3.5 h-3.5 opacity-75" />
                            <span>{v.label}</span>
                          </span>
                          <span className="text-[11px] text-[#6b7280] dark:text-[#9ca3af]">{v.note}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </form>

            {/* Right Column: Sticky Order Summary */}
            <aside className="lg:sticky lg:top-8 rounded-2xl border border-black/[0.09] dark:border-white/[0.1] bg-[#faf9f3] dark:bg-[#14171e] p-6 space-y-5">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#6b7280] dark:text-[#9ca3af]">
                  {activeCatalog.displayName}
                </div>
                <div className="mt-1 text-[20px] font-semibold tracking-tight break-words">
                  {workspaceName.trim() || 'New Workspace'}
                </div>
              </div>

              <div className="flex items-baseline justify-between gap-2 py-3.5 border-y border-black/[0.08] dark:border-white/[0.08]">
                <span className="text-[14px] font-semibold">{selectedPlan.label}</span>
                <span className="text-[20px] font-semibold tabular-nums">
                  {!isSalesOnly && selectedPlan.priceInr !== null ? (
                    <>
                      ₹{selectedPlan.priceInr.toLocaleString('en-IN')}
                      <span className="text-[12px] font-normal text-[#5a5a58] dark:text-[#9ca3af]">
                        /{selectedPlan.billingUnit}
                      </span>
                    </>
                  ) : (
                    <span className="text-[13px] font-medium text-[#5a5a58] dark:text-[#9ca3af]">
                      Talk to sales
                    </span>
                  )}
                </span>
              </div>

              {!isSalesOnly && selectedPlan.priceInr !== null && (
                <div className="rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#111318] p-3 space-y-2">
                  {!couponOpen && !appliedCoupon ? (
                    <button
                      type="button"
                      onClick={() => setCouponOpen(true)}
                      className="text-[12px] font-semibold text-[#0d3b2e] dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      Have a coupon code?
                    </button>
                  ) : appliedCoupon ? (
                    <div className="space-y-1.5 text-[12px]">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-semibold text-[#0d3b2e] dark:text-emerald-400">
                          {appliedCoupon.code}
                        </span>
                        <button
                          type="button"
                          onClick={handleRemoveCoupon}
                          className="text-[11.5px] font-medium text-[#5a5a58] dark:text-[#9ca3af] hover:underline cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                      <div className="flex justify-between text-[#5a5a58] dark:text-[#9ca3af] tabular-nums">
                        <span>Subtotal</span>
                        <span>₹{appliedCoupon.originalAmountInr.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="flex justify-between text-[#0d3b2e] dark:text-emerald-400 tabular-nums">
                        <span>Discount</span>
                        <span>-₹{appliedCoupon.discountInr.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="flex justify-between font-semibold text-[13px] pt-1 border-t border-black/[0.07] dark:border-white/[0.08] tabular-nums">
                        <span>Total due today</span>
                        <span>₹{appliedCoupon.finalAmountInr.toLocaleString('en-IN')}</span>
                      </div>
                      <p className="text-[11px] text-[#6b7280] dark:text-[#9ca3af] leading-snug">
                        Standard monthly renewal (₹{selectedPlan.priceInr.toLocaleString('en-IN')}/{selectedPlan.billingUnit}) applies after this payment.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={couponInput}
                          onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                          placeholder="COUPON CODE"
                          className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border border-black/[0.12] dark:border-white/[0.14] bg-transparent font-mono text-[12px] uppercase"
                        />
                        <button
                          type="button"
                          disabled={couponValidating || couponInput.trim().length < 2}
                          onClick={() => void validateCouponCode(couponInput, vertical, planTier)}
                          className="h-8 px-3 rounded-lg bg-[#0d3b2e] dark:bg-white text-[#f7f6ec] dark:text-[#111827] text-[12px] font-semibold disabled:opacity-45 cursor-pointer"
                        >
                          {couponValidating ? '...' : 'Apply'}
                        </button>
                      </div>
                      {couponError && (
                        <p className="text-[11.5px] text-rose-600 dark:text-rose-400">{couponError}</p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {highlights.length > 0 && (
                <ul className="space-y-2">
                  {highlights.slice(0, 4).map((h, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-2 text-[12.5px] text-[#464642] dark:text-[#c7ccd4] leading-snug"
                    >
                      <Check className="w-3.5 h-3.5 text-[#0d3b2e] dark:text-emerald-400 shrink-0 mt-0.5" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              )}

              {!isSalesOnly && (
                <label className="flex items-start gap-2 text-[11.5px] leading-snug text-[#5a5a58] dark:text-[#9ca3af] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                    className="mt-0.5 accent-[#0d3b2e] dark:accent-emerald-400 shrink-0 cursor-pointer"
                  />
                  <span>
                    I agree to the{' '}
                    <a
                      href="https://tharo.tech/terms"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-[#0d3b2e] dark:text-emerald-400 underline underline-offset-2"
                    >
                      Terms of Service
                    </a>
                    ,{' '}
                    <a
                      href="https://tharo.tech/privacy"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-[#0d3b2e] dark:text-emerald-400 underline underline-offset-2"
                    >
                      Privacy Policy
                    </a>
                    , and{' '}
                    <a
                      href="https://tharo.tech/refunds"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-[#0d3b2e] dark:text-emerald-400 underline underline-offset-2"
                    >
                      Refunds &amp; Cancellation Policy
                    </a>
                    .
                  </span>
                </label>
              )}

              {!isSalesOnly && !cashfreeConfigured ? (
                <button
                  type="button"
                  disabled={isSubmitting || workspaceName.trim().length < 2 || !acceptedTerms}
                  onClick={() => void handleRequestSalesOrFallback('billing_fallback')}
                  className="w-full h-11 rounded-xl bg-[#0d3b2e] hover:bg-[#082920] dark:bg-white dark:hover:bg-[#e5e7eb] text-[#f7f6ec] dark:text-[#111827] text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-45 transition cursor-pointer"
                >
                  {isSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <MessageSquare className="w-4 h-4" />
                  )}
                  <span>Request Priority Activation</span>
                </button>
              ) : (
                <button
                  type="submit"
                  form="app-onboarding-form"
                  disabled={
                    isSubmitting ||
                    workspaceName.trim().length < 2 ||
                    (!isSalesOnly && !acceptedTerms)
                  }
                  className="w-full h-11 rounded-xl bg-[#0d3b2e] hover:bg-[#082920] dark:bg-white dark:hover:bg-[#e5e7eb] text-[#f7f6ec] dark:text-[#111827] text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-45 transition cursor-pointer"
                >
                  {isSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : isSalesOnly ? (
                    <MessageSquare className="w-4 h-4" />
                  ) : (
                    <CreditCard className="w-4 h-4" />
                  )}
                  <span>
                    {isSubmitting
                      ? 'Submitting...'
                      : isSalesOnly
                        ? 'Talk to Sales'
                        : appliedCoupon?.isFreeCouponActivation
                          ? 'Activate Workspace (₹0)'
                          : `Pay ₹${Number(
                              appliedCoupon ? appliedCoupon.finalAmountInr : selectedPlan.priceInr
                            ).toLocaleString('en-IN')} & Launch`}
                  </span>
                  {!isSubmitting && <ArrowRight className="w-4 h-4" />}
                </button>
              )}

              <p className="text-[11.5px] text-center text-[#6b7280] dark:text-[#9ca3af] leading-relaxed">
                {workspaceName.trim().length < 2
                  ? 'Enter your business name to continue.'
                  : 'Direct Meta rates with 0% markup. Cancel renewal anytime.'}
              </p>
            </aside>
          </div>
        )}
      </div>
    </main>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense
      fallback={
        <div className="fixed inset-0 h-[100dvh] w-full flex items-center justify-center bg-[#f7f6ec] dark:bg-[#0b0d10] text-[13px] text-[#5c6670]">
          <Loader2 className="w-4 h-4 animate-spin mr-2" />
          <span>Loading workspace setup...</span>
        </div>
      }
    >
      <OnboardingContent />
    </Suspense>
  );
}
