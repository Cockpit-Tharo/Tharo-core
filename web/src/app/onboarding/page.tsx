'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  CreditCard,
  Loader2,
  MessageSquare,
  ShieldAlert,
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
      tagline: 'Single-location salons & boutique studios.',
      priceInr: 2499,
      billingUnit: 'month',
      ctaLabel: 'Continue with Basic',
      highlights: [],
      limits: { branches: 1, seats: 5, pipoCredits: 1000 },
    },
    {
      id: 'pro',
      label: 'Pro',
      tagline: 'Growing 2–3 branch chains & high-ticket flagships.',
      priceInr: 4999,
      billingUnit: 'month',
      popular: true,
      ctaLabel: 'Continue with Pro',
      highlights: [],
      limits: { branches: 3, seats: 15, pipoCredits: 2500 },
    },
    {
      id: 'ultra',
      label: 'Ultra',
      tagline: 'Multi-branch salon chains, franchises & central HQ control.',
      priceInr: 9999,
      billingUnit: 'month',
      ctaLabel: 'Continue with Ultra',
      highlights: [],
      limits: { branches: '4–15', seats: 50, pipoCredits: 6000 },
    },
    {
      id: 'custom',
      label: 'Custom',
      tagline: 'National salon & academy groups with custom ERP connectors.',
      priceInr: null,
      billingUnit: 'custom',
      ctaLabel: 'Talk to Sales',
      highlights: [],
      limits: { branches: '16+', seats: 'Custom', pipoCredits: 'Custom' },
    },
  ],
};

const VERTICAL_CHOICES = [
  { id: 'salon', label: 'Salons & Spas', subtitle: 'Chairs, stylists, POS, packages & WhatsApp reminders', live: true },
  { id: 'wedding', label: 'Event & Wedding Planners', subtitle: 'Invites, RSVPs, gate pass & guest concierge (Talk to Sales)', live: false },
  { id: 'dental', label: 'Dental Clinics', subtitle: 'Operatories, doctors, treatment billing & recall (Talk to Sales)', live: false },
  { id: 'broker_os', label: 'Real Estate Channel Partners', subtitle: 'Multi-rep WhatsApp teams, listings & site visits (Talk to Sales)', live: false },
  { id: 'developer_os', label: 'Real Estate Developers', subtitle: 'Projects, unit inventory, milestones & booking CRM (Talk to Sales)', live: false },
] as const;

function OnboardingContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnedOrderId = searchParams.get('orderId') || '';

  const [workspaceName, setWorkspaceName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [vertical, setVertical] = useState<string>('salon');
  const [planTier, setPlanTier] = useState<string>('pro');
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
      const token = await getAuthToken();
      if (!token && !cancelled) {
        router.replace('/login?next=/onboarding');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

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
        const res = await apiClient(`/api/saas/checkout/${encodeURIComponent(returnedOrderId)}/status`);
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
          if (targetHost && typeof window !== 'undefined' && !targetHost.includes(window.location.host)) {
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

    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      const res = await apiClient<{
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
          returnUrl: typeof window !== 'undefined' ? `${window.location.origin}/onboarding` : undefined,
        }),
      });
      setCheckoutOrder({
        orderId: res.orderId,
        checkoutUrl: res.checkoutUrl || '',
        amountInr: res.amountInr,
        redirectUrl: res.redirectUrl,
        status: 'pending',
      });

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
          setErrorMsg('Checkout window closed before payment completed. Click Continue to try again.');
          return;
        }
        if (outcome.outcome === 'completed') {
          router.replace(`/onboarding?orderId=${encodeURIComponent(res.orderId)}`);
          return;
        }
      } else if (res.checkoutUrl && typeof window !== 'undefined' && !res.checkoutUrl.includes(window.location.pathname)) {
        window.location.href = res.checkoutUrl;
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to initiate Cashfree checkout.';
      if (message.toLowerCase().includes('not configured') || message.toLowerCase().includes('unconfigured')) {
        setCashfreeConfigured(false);
      }
      setErrorMsg(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen w-full flex items-center justify-center px-4 py-10 bg-[#f6f7f9] dark:bg-[#0b0c0e] text-[#111827] dark:text-[#f4f5f7]">
      <div className="w-full max-w-[560px] rounded-[24px] border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 shadow-[0_18px_48px_rgba(0,0,0,0.08)] dark:shadow-[0_24px_60px_rgba(0,0,0,0.45)] p-7 sm:p-8 space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-[22px] font-semibold tracking-[-0.02em]">Create your workspace</h1>
            <p className="mt-1 text-[13px] text-[#5c6670] dark:text-[#9ca3af]">
              Select your business vertical and plan
            </p>
          </div>
          <Link
            href="/"
            className="h-8 px-3 rounded-xl border border-black/[0.08] dark:border-white/[0.12] text-[12px] font-medium text-[#5c6670] dark:text-[#9ca3af] hover:text-[#111827] dark:hover:text-white inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </Link>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-amber-500/30 bg-amber-50/90 dark:bg-amber-950/35 px-3.5 py-2.5 text-[13px] text-amber-900 dark:text-amber-200 flex items-center gap-2"
          >
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {leadConfirmed ? (
          <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-5 space-y-2">
            <div className="flex items-center gap-2 text-[14px] font-semibold text-emerald-800 dark:text-emerald-200">
              <CheckCircle2 className="w-4 h-4" />
              <span>Request saved — our team will activate your workspace shortly.</span>
            </div>
            <p className="text-[12px] text-[#5c6670] dark:text-[#9ca3af]">
              We received your setup request for <strong>{workspaceName}</strong> ({activeCatalog.displayName}).
            </p>
          </div>
        ) : returnedOrderId ? (
          <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.09] bg-[#f8f9fb] dark:bg-[#1a1d24] p-6 text-center space-y-3">
            <Loader2 className="w-6 h-6 animate-spin mx-auto text-[#111827] dark:text-white" />
            <div className="text-[14px] font-semibold">Confirming Cashfree payment</div>
            <p className="text-[12px] text-[#5c6670] dark:text-[#9ca3af]">
              Order {returnedOrderId} is verifying ({checkoutOrder?.status || 'pending'}). Your workspace will open automatically as soon as webhook confirmation arrives.
            </p>
          </div>
        ) : (
          <form onSubmit={handleCheckout} className="space-y-5">
            <div>
              <label htmlFor="ws-name" className="block text-[12px] font-medium text-[#374151] dark:text-[#d1d5db] mb-1.5">
                Business / Workspace Name
              </label>
              <div className="relative">
                <Building2 className="w-4 h-4 text-[#9ca3af] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="ws-name"
                  type="text"
                  required
                  value={workspaceName}
                  onChange={(e) => setWorkspaceName(e.target.value)}
                  placeholder="Aura Luxury Salon"
                  className="w-full h-10 pl-9 pr-3 rounded-xl border border-black/[0.1] dark:border-white/[0.14] bg-white/85 dark:bg-[#1b1e26] text-[13px] outline-none focus:border-black/35 dark:focus:border-white/35"
                />
              </div>
            </div>

            <div>
              <span className="block text-[12px] font-medium text-[#374151] dark:text-[#d1d5db] mb-2">
                Select Vertical
              </span>
              <div className="grid grid-cols-1 gap-2">
                {VERTICAL_CHOICES.map((v) => {
                  const selected = vertical === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        setVertical(v.id);
                        setLeadConfirmed(false);
                        setErrorMsg(null);
                      }}
                      className={`w-full text-left rounded-xl border px-3.5 py-2.5 transition cursor-pointer flex items-center justify-between gap-3 ${
                        selected
                          ? 'border-[#111827] dark:border-white bg-black/[0.03] dark:bg-white/[0.06]'
                          : 'border-black/[0.08] dark:border-white/[0.1] hover:bg-black/[0.02] dark:hover:bg-white/[0.03]'
                      }`}
                    >
                      <div>
                        <div className="text-[13px] font-semibold">{v.label}</div>
                        <div className="text-[12px] text-[#5c6670] dark:text-[#9ca3af]">{v.subtitle}</div>
                      </div>
                      {selected && <CheckCircle2 className="w-4 h-4 text-[#16a34a] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {!isComingSoon ? (
              <div>
                <span className="block text-[12px] font-medium text-[#374151] dark:text-[#d1d5db] mb-2">
                  Choose Salon OS Plan
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {activeCatalog.plans.map((p) => {
                    const active = planTier === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setPlanTier(p.id)}
                        className={`text-left rounded-xl border p-3.5 transition cursor-pointer ${
                          active
                            ? 'border-[#111827] dark:border-white bg-black/[0.03] dark:bg-white/[0.06]'
                            : 'border-black/[0.08] dark:border-white/[0.1]'
                        }`}
                      >
                        <div className="text-[13px] font-semibold">{p.label}</div>
                        <div className="text-[15px] font-semibold tabular-nums mt-0.5">
                          {p.priceInr !== null ? `₹${p.priceInr.toLocaleString('en-IN')}/mo` : 'Talk to Sales'}
                        </div>
                        <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af] mt-1">
                          {p.limits.branches} branch · {p.limits.seats} seats · {p.limits.pipoCredits} Cr
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-black/[0.08] dark:border-white/[0.1] bg-black/[0.02] dark:bg-white/[0.04] p-4 space-y-2.5">
                <div className="text-[13px] font-semibold">{activeCatalog.displayName}</div>
                <p className="text-[12px] text-[#5c6670] dark:text-[#9ca3af]">
                  This vertical is onboarded directly by our engineering &amp; sales desk with custom workflow setup.
                </p>
                <input
                  type="tel"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="Optional WhatsApp / phone for callback"
                  className="w-full h-9 px-3 rounded-xl border border-black/[0.1] dark:border-white/[0.14] bg-white dark:bg-[#1b1e26] text-[12px] outline-none"
                />
              </div>
            )}

            {!isSalesOnly && !cashfreeConfigured ? (
              <button
                type="button"
                disabled={isSubmitting || !workspaceName.trim()}
                onClick={() => void handleRequestSalesOrFallback('billing_fallback')}
                className="w-full h-10 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-[13px] font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-45 transition cursor-pointer"
              >
                {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <MessageSquare className="w-4 h-4" />}
                <span>Request Priority Activation</span>
                {!isSubmitting && <ArrowRight className="w-4 h-4" />}
              </button>
            ) : (
              <button
                type="submit"
                disabled={isSubmitting || !workspaceName.trim()}
                className="w-full h-10 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-[13px] font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-45 transition cursor-pointer"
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
                    ? 'Submitting'
                    : isSalesOnly
                    ? 'Talk to Sales'
                    : `Continue to Cashfree Checkout`}
                </span>
                {!isSubmitting && <ArrowRight className="w-4 h-4" />}
              </button>
            )}
          </form>
        )}
      </div>
    </main>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen w-full flex items-center justify-center bg-[#f6f7f9] dark:bg-[#0b0c0e] text-[13px] text-[#5c6670]">
          <Loader2 className="w-4 h-4 animate-spin mr-2" />
          <span>Loading workspace setup</span>
        </div>
      }
    >
      <OnboardingContent />
    </Suspense>
  );
}
