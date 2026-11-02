'use client';

import React, { useState, useEffect } from 'react';
import { Tenant } from '@/types';
import { apiClient } from '@/lib/api';
import {
  Plug,
  CreditCard,
  PhoneCall,
  Target,
  QrCode,
  ShieldCheck,
  Zap,
  ArrowUpRight,
  ExternalLink,
  CheckCircle2,
  RefreshCw,
  Copy,
  Check,
  Send,
  Sparkles,
  Phone,
  X,
  Globe,
  Settings,
  Key,
  Eye,
  EyeOff,
  Lock,
  AlertCircle,
  ArrowLeft
} from 'lucide-react';

interface ConnectorsViewProps {
  tenant: Tenant | null;
  onBack?: () => void;
}

type CategoryFilter = 'all' | 'payments' | 'marketing' | 'voice';
type ConnectorId = 'razorpay' | 'stripe' | 'capi' | 'telephony' | 'upicall';

export const ConnectorsView: React.FC<ConnectorsViewProps> = ({ tenant, onBack }) => {
  const [activeCategory, setActiveCategory] = useState<CategoryFilter>('all');
  
  // Modals
  const [activeTestModal, setActiveTestModal] = useState<ConnectorId | null>(null);
  const [activeConfigModal, setActiveConfigModal] = useState<ConnectorId | null>(null);

  // Live Gateway & Connector Configuration Statuses
  const [gatewayStatus, setGatewayStatus] = useState<any>({
    razorpay: { enabled: true, keyIdMasked: 'rzp_live_••••' },
    stripe: { enabled: true, publishableKeyMasked: 'pk_live_••••' },
    upiDirect: { enabled: true, vpa: 'tharo.clinic@icici', payeeName: 'Tharo Health' }
  });
  const [metaStatus, setMetaStatus] = useState<any>({
    configured: true,
    pixelId: '8921••••9201'
  });
  const [telephonyStatus, setTelephonyStatus] = useState<any>({
    twilioConfigured: true,
    phoneNumber: '+1 (555) 019-2831'
  });

  // Fetch live connector statuses on mount
  useEffect(() => {
    const fetchStatuses = async () => {
      try {
        const gwRes = await apiClient('/api/payments/gateways');
        if (gwRes?.gateways) setGatewayStatus(gwRes.gateways);
      } catch (err) {
        // Fallback to active mock state if local dev without backend
      }

      try {
        const metaRes = await apiClient('/api/meta-ads/config');
        if (metaRes) setMetaStatus(metaRes);
      } catch (err) {}

      try {
        const telRes = await apiClient('/api/telephony/config');
        if (telRes) setTelephonyStatus(telRes);
      } catch (err) {}
    };

    fetchStatuses();
  }, []);

  // Razorpay Test State
  const [rzpAmount, setRzpAmount] = useState('1500');
  const [rzpDesc, setRzpDesc] = useState('Consultation & Treatment Advance');
  const [rzpPhone, setRzpPhone] = useState('+919876543210');
  const [rzpLoading, setRzpLoading] = useState(false);
  const [rzpResult, setRzpResult] = useState<any>(null);

  // Stripe Test State
  const [stripeAmount, setStripeAmount] = useState('50');
  const [stripeCurrency, setStripeCurrency] = useState('usd');
  const [stripeTitle, setStripeTitle] = useState('International Care Package');
  const [stripeLoading, setStripeLoading] = useState(false);
  const [stripeResult, setStripeResult] = useState<any>(null);

  // Meta CAPI Test State
  const [capiEvent, setCapiEvent] = useState('QualifiedLead');
  const [capiPhone, setCapiPhone] = useState('+919876543210');
  const [capiLeadId, setCapiLeadId] = useState('lead_98234190823');
  const [capiValue, setCapiValue] = useState('3500');
  const [capiLoading, setCapiLoading] = useState(false);
  const [capiResult, setCapiResult] = useState<any>(null);

  // Telephony Test State
  const [telephonyPhone, setTelephonyPhone] = useState('+919876543210');
  const [callType, setCallType] = useState<'outbound_twilio' | 'whatsapp_button'>('whatsapp_button');
  const [telephonyLoading, setTelephonyLoading] = useState(false);
  const [telephonyResult, setTelephonyResult] = useState<any>(null);

  // Configuration Form States
  const [rzpConfigKeyId, setRzpConfigKeyId] = useState('');
  const [rzpConfigKeySecret, setRzpConfigKeySecret] = useState('');
  const [rzpConfigWebhookSecret, setRzpConfigWebhookSecret] = useState('');
  const [showRzpSecret, setShowRzpSecret] = useState(false);
  const [configSaving, setConfigSaving] = useState(false);
  const [configSuccess, setConfigSuccess] = useState<string | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);

  const [stripePublishableKey, setStripePublishableKey] = useState('');
  const [stripeSecretKey, setStripeSecretKey] = useState('');
  const [stripeWebhookSecret, setStripeWebhookSecret] = useState('');
  const [showStripeSecret, setShowStripeSecret] = useState(false);

  const [metaPixelId, setMetaPixelId] = useState('');
  const [metaAccessToken, setMetaAccessToken] = useState('');
  const [metaTestCode, setMetaTestCode] = useState('');
  const [showMetaToken, setShowMetaToken] = useState(false);

  const [twilioSid, setTwilioSid] = useState('');
  const [twilioAuthToken, setTwilioAuthToken] = useState('');
  const [twilioPhoneNum, setTwilioPhoneNum] = useState('');
  const [showTwilioToken, setShowTwilioToken] = useState(false);

  const [upiVpa, setUpiVpa] = useState('');
  const [upiPayee, setUpiPayee] = useState('');

  const [copiedText, setCopiedText] = useState<string | null>(null);

  const copyToClipboard = (text: string, label: string = 'copied') => {
    navigator.clipboard.writeText(text);
    setCopiedText(label);
    setTimeout(() => setCopiedText(null), 2500);
  };

  // ── SAVE HANDLERS ──────────────────────────────────────────────────────────

  const handleSaveRazorpayConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setConfigSaving(true);
    setConfigError(null);
    setConfigSuccess(null);
    try {
      await apiClient('/api/payments/gateways/config', {
        method: 'PUT',
        body: JSON.stringify({
          gateway: 'razorpay',
          config: {
            enabled: true,
            keyId: rzpConfigKeyId,
            keySecret: rzpConfigKeySecret,
            webhookSecret: rzpConfigWebhookSecret
          }
        })
      });
      setConfigSuccess('Razorpay API keys vaulted and connected successfully!');
      setGatewayStatus((prev: any) => ({
        ...prev,
        razorpay: { enabled: true, keyIdMasked: `${rzpConfigKeyId.slice(0, 8)}••••` }
      }));
      setTimeout(() => {
        setActiveConfigModal(null);
        setConfigSuccess(null);
      }, 1500);
    } catch (err: any) {
      setConfigError(err.message || 'Failed to save Razorpay configuration');
    } finally {
      setConfigSaving(false);
    }
  };

  const handleSaveStripeConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setConfigSaving(true);
    setConfigError(null);
    setConfigSuccess(null);
    try {
      await apiClient('/api/payments/gateways/config', {
        method: 'PUT',
        body: JSON.stringify({
          gateway: 'stripe',
          config: {
            enabled: true,
            publishableKey: stripePublishableKey,
            secretKey: stripeSecretKey,
            webhookSecret: stripeWebhookSecret
          }
        })
      });
      setConfigSuccess('Stripe global gateway configured successfully!');
      setGatewayStatus((prev: any) => ({
        ...prev,
        stripe: { enabled: true, publishableKeyMasked: `${stripePublishableKey.slice(0, 8)}••••` }
      }));
      setTimeout(() => {
        setActiveConfigModal(null);
        setConfigSuccess(null);
      }, 1500);
    } catch (err: any) {
      setConfigError(err.message || 'Failed to save Stripe configuration');
    } finally {
      setConfigSaving(false);
    }
  };

  const handleSaveMetaCapiConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setConfigSaving(true);
    setConfigError(null);
    setConfigSuccess(null);
    try {
      await apiClient('/api/meta-ads/config', {
        method: 'PUT',
        body: JSON.stringify({
          pixelId: metaPixelId,
          accessToken: metaAccessToken,
          testEventCode: metaTestCode
        })
      });
      setConfigSuccess('Meta Pixel & CAPI access token saved successfully!');
      setMetaStatus({
        configured: true,
        pixelId: `${metaPixelId.slice(0, 4)}••••${metaPixelId.slice(-4)}`
      });
      setTimeout(() => {
        setActiveConfigModal(null);
        setConfigSuccess(null);
      }, 1500);
    } catch (err: any) {
      setConfigError(err.message || 'Failed to save Meta CAPI configuration');
    } finally {
      setConfigSaving(false);
    }
  };

  const handleSaveTelephonyConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setConfigSaving(true);
    setConfigError(null);
    setConfigSuccess(null);
    try {
      await apiClient('/api/telephony/config', {
        method: 'PUT',
        body: JSON.stringify({
          twilioAccountSid: twilioSid,
          twilioAuthToken: twilioAuthToken,
          twilioPhoneNumber: twilioPhoneNum
        })
      });
      setConfigSuccess('Twilio Voice & WhatsApp calling parameters saved!');
      setTelephonyStatus({
        twilioConfigured: true,
        phoneNumber: twilioPhoneNum
      });
      setTimeout(() => {
        setActiveConfigModal(null);
        setConfigSuccess(null);
      }, 1500);
    } catch (err: any) {
      setConfigError(err.message || 'Failed to save Telephony configuration');
    } finally {
      setConfigSaving(false);
    }
  };

  const handleSaveUpiConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setConfigSaving(true);
    setConfigError(null);
    setConfigSuccess(null);
    try {
      await apiClient('/api/payments/gateways/config', {
        method: 'PUT',
        body: JSON.stringify({
          gateway: 'upiDirect',
          config: {
            enabled: true,
            vpa: upiVpa,
            payeeName: upiPayee
          }
        })
      });
      setConfigSuccess('Direct NPCI UPI VPA updated successfully!');
      setGatewayStatus((prev: any) => ({
        ...prev,
        upiDirect: { enabled: true, vpa: upiVpa, payeeName: upiPayee }
      }));
      setTimeout(() => {
        setActiveConfigModal(null);
        setConfigSuccess(null);
      }, 1500);
    } catch (err: any) {
      setConfigError(err.message || 'Failed to save UPI configuration');
    } finally {
      setConfigSaving(false);
    }
  };

  // ── TEST RUNNERS ───────────────────────────────────────────────────────────

  const handleGenerateRazorpayLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setRzpLoading(true);
    setRzpResult(null);
    try {
      const res = await apiClient('/api/payments/razorpay/create-link', {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(rzpAmount),
          description: rzpDesc,
          customerPhone: rzpPhone,
          notifyViaWhatsApp: false
        })
      });
      setRzpResult(res.paymentLink);
    } catch (err: any) {
      setRzpResult({ error: err.message || 'Could not generate Razorpay link' });
    } finally {
      setRzpLoading(false);
    }
  };

  const handleGenerateStripeSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setStripeLoading(true);
    setStripeResult(null);
    try {
      const res = await apiClient('/api/payments/stripe/create-link', {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(stripeAmount),
          currency: stripeCurrency,
          title: stripeTitle,
          notifyViaWhatsApp: false
        })
      });
      setStripeResult(res.checkoutSession);
    } catch (err: any) {
      setStripeResult({ error: err.message || 'Could not generate Stripe session' });
    } finally {
      setStripeLoading(false);
    }
  };

  const handleDispatchCAPI = async (e: React.FormEvent) => {
    e.preventDefault();
    setCapiLoading(true);
    setCapiResult(null);
    try {
      const res = await apiClient('/api/meta-ads/capi/event', {
        method: 'POST',
        body: JSON.stringify({
          eventName: capiEvent,
          userPhone: capiPhone,
          leadId: capiLeadId,
          value: Number(capiValue),
          currency: 'INR'
        })
      });
      setCapiResult(res);
    } catch (err: any) {
      setCapiResult({ error: err.message || 'Failed to dispatch CAPI event' });
    } finally {
      setCapiLoading(false);
    }
  };

  const handleTriggerTelephony = async (e: React.FormEvent) => {
    e.preventDefault();
    setTelephonyLoading(true);
    setTelephonyResult(null);
    try {
      if (callType === 'whatsapp_button') {
        const res = await apiClient('/api/telephony/whatsapp/send-call-invite', {
          method: 'POST',
          body: JSON.stringify({
            tenantId: tenant?.id,
            toPhone: telephonyPhone,
            agentName: 'Senior Care Specialist',
            slotText: 'today between 3:00 PM - 5:00 PM'
          })
        });
        setTelephonyResult(res);
      } else {
        const res = await apiClient('/api/telephony/twilio/call', {
          method: 'POST',
          body: JSON.stringify({
            tenantId: tenant?.id,
            to: telephonyPhone,
            message: 'Hello, this is a reminder from Tharo Clinic regarding your upcoming consultation.'
          })
        });
        setTelephonyResult(res);
      }
    } catch (err: any) {
      setTelephonyResult({ error: err.message || 'Telephony dispatch failed' });
    } finally {
      setTelephonyLoading(false);
    }
  };

  // ── CONNECTOR BENTO TILES DATA ─────────────────────────────────────────────

  const connectors = [
    {
      id: 'razorpay' as ConnectorId,
      name: 'Razorpay Gateway',
      category: 'payments',
      badge: gatewayStatus?.razorpay?.enabled ? 'Active & Ready' : 'Setup Required',
      badgeActive: !!gatewayStatus?.razorpay?.enabled,
      icon: <CreditCard className="w-5 h-5 text-indigo-600" />,
      iconBg: 'bg-indigo-50/90 dark:bg-indigo-950/40 border border-indigo-150/60 dark:border-indigo-800/60 text-indigo-600 dark:text-indigo-400',
      tagline: 'Collect domestic UPI Intent, Google Pay, PhonePe & Cards directly inside WhatsApp chats.',
      specs: ['UPI Intent', 'T+1 Settlement', 'CAPI Sync'],
      actionLabel: 'Test Link',
      onConfigure: () => {
        setConfigError(null);
        setConfigSuccess(null);
        setActiveConfigModal('razorpay');
      },
      onTest: () => setActiveTestModal('razorpay')
    },
    {
      id: 'stripe' as ConnectorId,
      name: 'Stripe International',
      category: 'payments',
      badge: gatewayStatus?.stripe?.enabled ? 'Active & Ready' : 'Setup Required',
      badgeActive: !!gatewayStatus?.stripe?.enabled,
      icon: <Globe className="w-5 h-5 text-purple-600" />,
      iconBg: 'bg-purple-50/90 dark:bg-purple-950/40 border border-purple-150/60 dark:border-purple-800/60 text-purple-600 dark:text-purple-400',
      tagline: 'Accept cross-border payments across 135+ currencies with Apple Pay & card tokenization.',
      specs: ['135+ Currencies', 'Apple Pay', 'PCI-DSS Level 1'],
      actionLabel: 'Test Checkout',
      onConfigure: () => {
        setConfigError(null);
        setConfigSuccess(null);
        setActiveConfigModal('stripe');
      },
      onTest: () => setActiveTestModal('stripe')
    },
    {
      id: 'upicall' as ConnectorId,
      name: 'Direct NPCI UPI',
      category: 'payments',
      badge: '0% Gateway Fee',
      badgeActive: true,
      icon: <QrCode className="w-5 h-5 text-amber-600" />,
      iconBg: 'bg-amber-50/90 dark:bg-amber-950/40 border border-amber-150/60 dark:border-amber-800/60 text-amber-600 dark:text-amber-400',
      tagline: 'Instant peer-to-merchant UPI deep links and dynamic 300x300 QR codes straight to your VPA.',
      specs: ['Zero Commission', 'Direct VPA', 'Instant Credit'],
      actionLabel: 'Test QR Code',
      onConfigure: () => {
        setConfigError(null);
        setConfigSuccess(null);
        setActiveConfigModal('upicall');
      },
      onTest: () => setActiveTestModal('razorpay')
    },
    {
      id: 'capi' as ConnectorId,
      name: 'Meta Ads & CAPI',
      category: 'marketing',
      badge: metaStatus?.configured ? 'Active & Verified' : 'Needs Config',
      badgeActive: !!metaStatus?.configured,
      icon: <Target className="w-5 h-5 text-blue-600" />,
      iconBg: 'bg-blue-50/90 dark:bg-blue-950/40 border border-blue-150/60 dark:border-blue-800/60 text-blue-600 dark:text-blue-400',
      tagline: 'Server-side conversion feedback to optimize Meta Ads ROAS and qualify leads in under 5 seconds.',
      specs: ['100% Match', 'HMAC SHA-256', 'Graph v21.0'],
      actionLabel: 'Test CAPI Event',
      onConfigure: () => {
        setConfigError(null);
        setConfigSuccess(null);
        setActiveConfigModal('capi');
      },
      onTest: () => setActiveTestModal('capi')
    },
    {
      id: 'telephony' as ConnectorId,
      name: 'Telephony & Voice',
      category: 'voice',
      badge: telephonyStatus?.twilioConfigured ? 'Hybrid Active' : 'Setup Required',
      badgeActive: !!telephonyStatus?.twilioConfigured,
      icon: <PhoneCall className="w-5 h-5 text-teal-600" />,
      iconBg: 'bg-teal-50/90 dark:bg-teal-950/40 border border-teal-150/60 dark:border-teal-800/60 text-teal-600 dark:text-teal-400',
      tagline: 'Smart calling bridge pairing free WhatsApp inbound VoIP with automated Twilio outbound dialer.',
      specs: ['Voice Routing', 'WhatsApp Buttons', 'Call Recording'],
      actionLabel: 'Simulate Call',
      onConfigure: () => {
        setConfigError(null);
        setConfigSuccess(null);
        setActiveConfigModal('telephony');
      },
      onTest: () => setActiveTestModal('telephony')
    }
  ];

  const filteredConnectors = activeCategory === 'all'
    ? connectors
    : connectors.filter(c => c.category === activeCategory);

  return (
    <div className="flex-1 flex flex-col h-full bg-transparent overflow-y-auto font-sans select-none">
      {/* ── SUB-HEADER: MONOCHROME PILL & SEGMENTED HIERARCHY ── */}
      <div className="px-5 md:px-8 pt-5 pb-3 shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/60 dark:border-slate-800/80">
        <div className="flex items-center gap-2.5 overflow-x-auto scrollbar-none">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="p-1.5 sm:px-2.5 sm:py-1 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition shadow-2xs cursor-pointer flex items-center gap-1 text-xs font-semibold shrink-0 group"
              title="Go back to previous page"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white transition" />
              <span className="hidden sm:inline">Back</span>
            </button>
          )}

          {/* Category Filters in Matte-Black Pill Segmented Controller */}
          <div className="flex items-center gap-1 p-1.5 rounded-[22px] bg-slate-100/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 w-fit">
          {[
            { id: 'all', label: 'All Pipes' },
            { id: 'payments', label: 'Payments & Gateways' },
            { id: 'marketing', label: 'Marketing & CAPI' },
            { id: 'voice', label: 'Telephony & Voice' }
          ].map(tab => {
            const isActive = activeCategory === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveCategory(tab.id as CategoryFilter)}
                className={`px-5 py-2 text-xs sm:text-[13px] font-semibold rounded-[16px] transition-all duration-200 cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-[#111b21] dark:bg-white text-white dark:text-[#111b21] shadow-xs font-bold scale-[1.01]'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-white/80 dark:hover:bg-slate-700/60'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
          </div>
        </div>

        {/* Tactile System Status Capsule */}
        <div className="flex items-center gap-2 flex-wrap text-xs">
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs text-[11px] font-semibold text-slate-700 dark:text-slate-300">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span>5 Modular Connectors</span>
          </div>
          <div className="flex items-center gap-1 px-3 py-1 rounded-full bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400" />
            <span>BYOK Encrypted</span>
          </div>
        </div>
      </div>

      {/* ── SOFT MINIMALIST BENTO GRID ── */}
      <div className="p-5 md:p-8 max-w-6xl w-full mx-auto flex-1">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4.5">
          {filteredConnectors.map((connector, idx) => (
            <div
              key={connector.id}
              style={{ animationDelay: `${idx * 45}ms` }}
              className="bg-white dark:bg-[#0f172a] rounded-3xl border border-slate-200/70 dark:border-slate-800/80 p-5 shadow-bento card-tactile shadow-bento-hover flex flex-col justify-between space-y-4 animate-stagger-settle relative overflow-hidden group"
            >
              {/* Subtle Ambient Hover Glow */}
              <div className="pointer-events-none absolute -top-12 -right-12 w-28 h-28 bg-[#008069]/5 dark:bg-[#008069]/10 rounded-full blur-2xl group-hover:scale-150 transition-transform duration-500" />

              <div className="space-y-3.5 relative z-10">
                {/* 1. Top Squircle Icon & Title Row */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 shadow-2xs ${connector.iconBg}`}>
                      {connector.icon}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold text-sm text-slate-900 dark:text-white tracking-tight truncate">
                        {connector.name}
                      </h3>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            connector.badgeActive ? 'bg-emerald-500' : 'bg-amber-400'
                          }`}
                        />
                        <span className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
                          {connector.badge}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. Strict Typographic Tagline (1 Clear Sentence) */}
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed min-h-[34px]">
                  {connector.tagline}
                </p>

                {/* 3. Tactile Spec Pills (Minimalist tags replacing heavy bullet checklists) */}
                <div className="flex items-center gap-1.5 flex-wrap pt-1">
                  {connector.specs.map((spec, sIdx) => (
                    <span
                      key={sIdx}
                      className="px-2.5 py-0.5 rounded-lg bg-slate-100/80 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 text-[10.5px] font-semibold border border-slate-200/50 dark:border-slate-700/50"
                    >
                      {spec}
                    </span>
                  ))}
                </div>
              </div>

              {/* 4. Action Bar (Monochrome Primary Pill + Ghost Test Pill) */}
              <div className="pt-2 grid grid-cols-2 gap-2 relative z-10">
                <button
                  type="button"
                  onClick={connector.onConfigure}
                  className="py-2 px-3 rounded-xl bg-[#111b21] dark:bg-white text-white dark:text-[#111b21] hover:bg-black dark:hover:bg-slate-100 text-xs font-semibold flex items-center justify-center gap-1.5 transition active:scale-97 shadow-2xs cursor-pointer"
                >
                  <Key className="w-3.5 h-3.5" />
                  <span>Configure</span>
                </button>

                <button
                  type="button"
                  onClick={connector.onTest}
                  className="py-2 px-3 rounded-xl bg-slate-100/90 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 transition border border-slate-200/60 dark:border-slate-700/60 active:scale-97 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400" />
                  <span className="truncate">{connector.actionLabel}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>


      {/* ════════════════════════════════════════════════════════════════════════
          CONFIGURATION MODALS (HOW CLIENT CONNECTS)
          ════════════════════════════════════════════════════════════════════════ */}

      {/* ── CONFIG MODAL 1: RAZORPAY ── */}
      {activeConfigModal === 'razorpay' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-xl w-full p-6 border border-[#e9edef] space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#e9edef] pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
                  <CreditCard className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-[#111b21]">Configure Razorpay Integration</h3>
                  <p className="text-[11px] text-[#54656f]">Connect your business Razorpay merchant account</p>
                </div>
              </div>
              <button onClick={() => setActiveConfigModal(null)} className="p-1 rounded-full text-[#54656f] hover:bg-[#e9edef]">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Step-by-step Setup Guide */}
            <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-lg text-xs space-y-1.5 text-indigo-950">
              <div className="font-bold flex items-center gap-1">
                <span>Setup Guide:</span>
                <a
                  href="https://dashboard.razorpay.com/app/keys"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-0.5 text-indigo-700 underline font-semibold ml-1 hover:text-indigo-900"
                >
                  <span>Open Razorpay API Keys</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <ol className="list-decimal pl-4 space-y-0.5 text-[11px] text-indigo-900">
                <li>Log in to Razorpay Dashboard &gt; Settings &gt; API Keys &gt; Generate Key.</li>
                <li>Copy <strong>Key ID</strong> and <strong>Key Secret</strong> into the fields below.</li>
                <li>Go to Webhooks &gt; Add New Webhook. Paste the Webhook URL below and select: <code>payment_link.paid</code>, <code>order.paid</code>, <code>payment.captured</code>.</li>
              </ol>
            </div>

            {/* 1-Click Copy Webhook URL */}
            <div className="space-y-1 text-xs">
              <label className="font-semibold text-[#111b21]">Your Unique Webhook Endpoint</label>
              <div className="flex items-center gap-2">
                <div className="flex-1 p-2 bg-[#f0f2f5] rounded border border-[#d1d7db] font-mono text-[11px] text-[#111b21] truncate">
                  https://api.tharo.tech/api/payments/razorpay/webhook
                </div>
                <button
                  type="button"
                  onClick={() => copyToClipboard('https://api.tharo.tech/api/payments/razorpay/webhook', 'rzp_webhook')}
                  className="px-3 py-2 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 text-indigo-700 font-semibold rounded text-xs flex items-center gap-1 transition"
                >
                  {copiedText === 'rzp_webhook' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedText === 'rzp_webhook' ? 'Copied' : 'Copy URL'}</span>
                </button>
              </div>
            </div>

            {/* Form */}
            <form onSubmit={handleSaveRazorpayConfig} className="space-y-3 text-xs pt-1">
              <div>
                <label className="font-semibold text-[#111b21] block mb-1">Razorpay Key ID</label>
                <input
                  type="text"
                  placeholder="rzp_live_..."
                  value={rzpConfigKeyId}
                  onChange={e => setRzpConfigKeyId(e.target.value)}
                  className="w-full px-3 py-2 border border-[#d1d7db] rounded-lg font-mono text-xs focus:outline-none focus:border-indigo-600"
                  required
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-[#111b21]">Razorpay Key Secret</label>
                  <button
                    type="button"
                    onClick={() => setShowRzpSecret(!showRzpSecret)}
                    className="text-[11px] text-[#54656f] hover:text-[#111b21] flex items-center gap-1"
                  >
                    {showRzpSecret ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    <span>{showRzpSecret ? 'Hide' : 'Show'}</span>
                  </button>
                </div>
                <input
                  type={showRzpSecret ? 'text' : 'password'}
                  placeholder="••••••••••••••••"
                  value={rzpConfigKeySecret}
                  onChange={e => setRzpConfigKeySecret(e.target.value)}
                  className="w-full px-3 py-2 border border-[#d1d7db] rounded-lg font-mono text-xs focus:outline-none focus:border-indigo-600"
                  required
                />
              </div>

              <div>
                <label className="font-semibold text-[#111b21] block mb-1">Webhook Secret (HMAC-SHA256)</label>
                <input
                  type="text"
                  placeholder="Enter secret set in Razorpay webhook settings"
                  value={rzpConfigWebhookSecret}
                  onChange={e => setRzpConfigWebhookSecret(e.target.value)}
                  className="w-full px-3 py-2 border border-[#d1d7db] rounded-lg font-mono text-xs focus:outline-none focus:border-indigo-600"
                />
              </div>

              {configError && (
                <div className="p-2.5 bg-red-50 text-red-700 border border-red-200 rounded-lg flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{configError}</span>
                </div>
              )}

              {configSuccess && (
                <div className="p-2.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                  <span>{configSuccess}</span>
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2 border-t border-[#e9edef]">
                <button
                  type="button"
                  onClick={() => setActiveConfigModal(null)}
                  className="px-4 py-2 border border-[#d1d7db] text-[#54656f] rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={configSaving}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg flex items-center gap-1.5 transition disabled:opacity-50"
                >
                  {configSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
                  <span>{configSaving ? 'Saving...' : 'Save & Connect Razorpay'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── CONFIG MODAL 2: STRIPE ── */}
      {activeConfigModal === 'stripe' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-xl w-full p-6 border border-[#e9edef] space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#e9edef] pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-purple-50 border border-purple-100 flex items-center justify-center text-purple-600">
                  <Globe className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-[#111b21]">Configure Stripe Global Payments</h3>
                  <p className="text-[11px] text-[#54656f]">Connect international credit cards and Apple Pay checkout</p>
                </div>
              </div>
              <button onClick={() => setActiveConfigModal(null)} className="p-1 rounded-full text-[#54656f] hover:bg-[#e9edef]">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Step-by-step Setup Guide */}
            <div className="p-3 bg-purple-50/70 border border-purple-200 rounded-lg text-xs space-y-1.5 text-purple-950">
              <div className="font-bold flex items-center gap-1">
                <span>Setup Guide:</span>
                <a
                  href="https://dashboard.stripe.com/apikeys"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-0.5 text-purple-700 underline font-semibold ml-1 hover:text-purple-900"
                >
                  <span>Open Stripe API Keys</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <ol className="list-decimal pl-4 space-y-0.5 text-[11px] text-purple-900">
                <li>Log in to Stripe Dashboard &gt; Developers &gt; API Keys.</li>
                <li>Copy <strong>Publishable key</strong> (<code>pk_live_...</code>) and <strong>Secret key</strong> (<code>sk_live_...</code>).</li>
                <li>Under Developers &gt; Webhooks, create an endpoint using the URL below and subscribe to: <code>checkout.session.completed</code>, <code>payment_intent.succeeded</code>.</li>
              </ol>
            </div>

            {/* 1-Click Copy Webhook URL */}
            <div className="space-y-1 text-xs">
              <label className="font-semibold text-[#111b21]">Your Stripe Webhook Endpoint</label>
              <div className="flex items-center gap-2">
                <div className="flex-1 p-2 bg-[#f0f2f5] rounded border border-[#d1d7db] font-mono text-[11px] text-[#111b21] truncate">
                  https://api.tharo.tech/api/payments/stripe/webhook
                </div>
                <button
                  type="button"
                  onClick={() => copyToClipboard('https://api.tharo.tech/api/payments/stripe/webhook', 'stripe_webhook')}
                  className="px-3 py-2 bg-purple-50 border border-purple-200 hover:bg-purple-100 text-purple-700 font-semibold rounded text-xs flex items-center gap-1 transition"
                >
                  {copiedText === 'stripe_webhook' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedText === 'stripe_webhook' ? 'Copied' : 'Copy URL'}</span>
                </button>
              </div>
            </div>

            {/* Form */}
            <form onSubmit={handleSaveStripeConfig} className="space-y-3 text-xs pt-1">
              <div>
                <label className="font-semibold text-[#111b21] block mb-1">Stripe Publishable Key</label>
                <input
                  type="text"
                  placeholder="pk_live_..."
                  value={stripePublishableKey}
                  onChange={e => setStripePublishableKey(e.target.value)}
                  className="w-full px-3 py-2 border border-[#d1d7db] rounded-lg font-mono text-xs focus:outline-none focus:border-purple-600"
                  required
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-[#111b21]">Stripe Secret Key</label>
                  <button
                    type="button"
                    onClick={() => setShowStripeSecret(!showStripeSecret)}
                    className="text-[11px] text-[#54656f] hover:text-[#111b21] flex items-center gap-1"
                  >
                    {showStripeSecret ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    <span>{showStripeSecret ? 'Hide' : 'Show'}</span>
                  </button>
                </div>
                <input
                  type={showStripeSecret ? 'text' : 'password'}
                  placeholder="sk_live_..."
                  value={stripeSecretKey}
                  onChange={e => setStripeSecretKey(e.target.value)}
                  className="w-full px-3 py-2 border border-[#d1d7db] rounded-lg font-mono text-xs focus:outline-none focus:border-purple-600"
                  required
                />
              </div>

              <div>
                <label className="font-semibold text-[#111b21] block mb-1">Signing Secret (whsec_...)</label>
                <input
                  type="text"
                  placeholder="whsec_..."
                  value={stripeWebhookSecret}
                  onChange={e => setStripeWebhookSecret(e.target.value)}
                  className="w-full px-3 py-2 border border-[#d1d7db] rounded-lg font-mono text-xs focus:outline-none focus:border-purple-600"
                />
              </div>

              {configError && (
                <div className="p-2.5 bg-red-50 text-red-700 border border-red-200 rounded-lg flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{configError}</span>
                </div>
              )}

              {configSuccess && (
                <div className="p-2.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                  <span>{configSuccess}</span>
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2 border-t border-[#e9edef]">
                <button
                  type="button"
                  onClick={() => setActiveConfigModal(null)}
                  className="px-4 py-2 border border-[#d1d7db] text-[#54656f] rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={configSaving}
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-semibold rounded-lg flex items-center gap-1.5 transition disabled:opacity-50"
                >
                  {configSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
                  <span>{configSaving ? 'Saving...' : 'Save & Connect Stripe'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── CONFIG MODAL 3: META ADS & CAPI ── */}
      {activeConfigModal === 'capi' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-xl w-full p-6 border border-[#e9edef] space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#e9edef] pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600">
                  <Target className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-[#111b21]">Configure Meta Ads & Conversions API (CAPI)</h3>
                  <p className="text-[11px] text-[#54656f]">Enable &lt;5s speed-to-lead and 24% lower CPL feedback loop</p>
                </div>
              </div>
              <button onClick={() => setActiveConfigModal(null)} className="p-1 rounded-full text-[#54656f] hover:bg-[#e9edef]">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Guide */}
            <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-lg text-xs space-y-1.5 text-blue-950">
              <div className="font-bold flex items-center gap-1">
                <span>Meta Setup Guide:</span>
                <a
                  href="https://business.facebook.com/events_manager2"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-0.5 text-blue-700 underline font-semibold ml-1 hover:text-blue-900"
                >
                  <span>Open Meta Events Manager</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <ol className="list-decimal pl-4 space-y-0.5 text-[11px] text-blue-900">
                <li>Go to Events Manager &gt; Data Sources &gt; Select your Pixel &gt; Settings.</li>
                <li>Under <strong>Conversions API</strong>, click <em>Generate access token</em>.</li>
                <li>In Meta App Dashboard &gt; Webhooks &gt; Leadgen, subscribe to: <code>leadgen</code> using the endpoint and token below.</li>
              </ol>
            </div>

            {/* Webhook URLs */}
            <div className="space-y-2 text-xs">
              <div>
                <label className="font-semibold text-[#111b21]">Lead Ads Webhook URL</label>
                <div className="flex items-center gap-2 mt-1">
                  <div className="flex-1 p-2 bg-[#f0f2f5] rounded border border-[#d1d7db] font-mono text-[11px] text-[#111b21] truncate">
                    https://api.tharo.tech/api/meta-ads/webhook
                  </div>
                  <button
                    type="button"
                    onClick={() => copyToClipboard('https://api.tharo.tech/api/meta-ads/webhook', 'meta_webhook')}
                    className="px-3 py-2 bg-blue-50 border border-blue-200 hover:bg-blue-100 text-blue-700 font-semibold rounded text-xs flex items-center gap-1 transition"
                  >
                    {copiedText === 'meta_webhook' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedText === 'meta_webhook' ? 'Copied' : 'Copy URL'}</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="font-semibold text-[#111b21]">Webhook Verify Token</label>
                <div className="flex items-center gap-2 mt-1">
                  <div className="flex-1 p-2 bg-[#f0f2f5] rounded border border-[#d1d7db] font-mono text-[11px] text-[#111b21]">
                    tharo_meta_verify_token_secure
                  </div>
                  <button
                    type="button"
                    onClick={() => copyToClipboard('tharo_meta_verify_token_secure', 'meta_token')}
                    className="px-3 py-2 bg-gray-100 border border-gray-200 hover:bg-gray-200 text-[#111b21] font-semibold rounded text-xs flex items-center gap-1 transition"
                  >
                    {copiedText === 'meta_token' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedText === 'meta_token' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Form */}
            <form onSubmit={handleSaveMetaCapiConfig} className="space-y-3 text-xs pt-1">
              <div>
                <label className="font-semibold text-[#111b21] block mb-1">Meta Pixel ID / Dataset ID</label>
                <input
                  type="text"
                  placeholder="e.g. 192830192830192"
                  value={metaPixelId}
                  onChange={e => setMetaPixelId(e.target.value)}
                  className="w-full px-3 py-2 border border-[#d1d7db] rounded-lg font-mono text-xs focus:outline-none focus:border-blue-600"
                  required
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-[#111b21]">Conversions API System User Access Token</label>
                  <button
                    type="button"
                    onClick={() => setShowMetaToken(!showMetaToken)}
                    className="text-[11px] text-[#54656f] hover:text-[#111b21] flex items-center gap-1"
                  >
                    {showMetaToken ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    <span>{showMetaToken ? 'Hide' : 'Show'}</span>
                  </button>
                </div>
                <input
                  type={showMetaToken ? 'text' : 'password'}
                  placeholder="EAAG..."
                  value={metaAccessToken}
                  onChange={e => setMetaAccessToken(e.target.value)}
                  className="w-full px-3 py-2 border border-[#d1d7db] rounded-lg font-mono text-xs focus:outline-none focus:border-blue-600"
                  required
                />
              </div>

              <div>
                <label className="font-semibold text-[#111b21] block mb-1">Test Event Code (Optional, for Live Diagnostics)</label>
                <input
                  type="text"
                  placeholder="e.g. TEST12345"
                  value={metaTestCode}
                  onChange={e => setMetaTestCode(e.target.value)}
                  className="w-full px-3 py-2 border border-[#d1d7db] rounded-lg font-mono text-xs focus:outline-none focus:border-blue-600"
                />
              </div>

              {configError && (
                <div className="p-2.5 bg-red-50 text-red-700 border border-red-200 rounded-lg flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{configError}</span>
                </div>
              )}

              {configSuccess && (
                <div className="p-2.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                  <span>{configSuccess}</span>
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2 border-t border-[#e9edef]">
                <button
                  type="button"
                  onClick={() => setActiveConfigModal(null)}
                  className="px-4 py-2 border border-[#d1d7db] text-[#54656f] rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={configSaving}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg flex items-center gap-1.5 transition disabled:opacity-50"
                >
                  {configSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
                  <span>{configSaving ? 'Saving...' : 'Save & Connect Meta CAPI'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── CONFIG MODAL 4: TELEPHONY & TWILIO ── */}
      {activeConfigModal === 'telephony' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-xl w-full p-6 border border-[#e9edef] space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#e9edef] pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-teal-50 border border-teal-100 flex items-center justify-center text-teal-600">
                  <PhoneCall className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-[#111b21]">Configure Telephony & Smart Calling</h3>
                  <p className="text-[11px] text-[#54656f]">Twilio Voice outbound engine + ₹0 WhatsApp inbound VoIP</p>
                </div>
              </div>
              <button onClick={() => setActiveConfigModal(null)} className="p-1 rounded-full text-[#54656f] hover:bg-[#e9edef]">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Guide */}
            <div className="p-3 bg-teal-50/70 border border-teal-200 rounded-lg text-xs space-y-1.5 text-teal-950">
              <div className="font-bold flex items-center gap-1">
                <span>Twilio Setup Guide:</span>
                <a
                  href="https://console.twilio.com"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-0.5 text-teal-700 underline font-semibold ml-1 hover:text-teal-900"
                >
                  <span>Open Twilio Console</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <ol className="list-decimal pl-4 space-y-0.5 text-[11px] text-teal-900">
                <li>Log in to Twilio Console &gt; Dashboard. Copy <strong>Account SID</strong> and <strong>Auth Token</strong>.</li>
                <li>Purchase or assign a Voice-enabled phone number.</li>
                <li>WhatsApp Inbound VoIP is natively supported at ₹0 via your verified WhatsApp WABA phone number.</li>
              </ol>
            </div>

            {/* Form */}
            <form onSubmit={handleSaveTelephonyConfig} className="space-y-3 text-xs pt-1">
              <div>
                <label className="font-semibold text-[#111b21] block mb-1">Twilio Account SID</label>
                <input
                  type="text"
                  placeholder="AC..."
                  value={twilioSid}
                  onChange={e => setTwilioSid(e.target.value)}
                  className="w-full px-3 py-2 border border-[#d1d7db] rounded-lg font-mono text-xs focus:outline-none focus:border-teal-600"
                  required
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-[#111b21]">Twilio Auth Token</label>
                  <button
                    type="button"
                    onClick={() => setShowTwilioToken(!showTwilioToken)}
                    className="text-[11px] text-[#54656f] hover:text-[#111b21] flex items-center gap-1"
                  >
                    {showTwilioToken ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    <span>{showTwilioToken ? 'Hide' : 'Show'}</span>
                  </button>
                </div>
                <input
                  type={showTwilioToken ? 'text' : 'password'}
                  placeholder="••••••••••••••••"
                  value={twilioAuthToken}
                  onChange={e => setTwilioAuthToken(e.target.value)}
                  className="w-full px-3 py-2 border border-[#d1d7db] rounded-lg font-mono text-xs focus:outline-none focus:border-teal-600"
                  required
                />
              </div>

              <div>
                <label className="font-semibold text-[#111b21] block mb-1">Twilio Outbound Caller ID / Phone Number</label>
                <input
                  type="text"
                  placeholder="+1 (555) 019-2831"
                  value={twilioPhoneNum}
                  onChange={e => setTwilioPhoneNum(e.target.value)}
                  className="w-full px-3 py-2 border border-[#d1d7db] rounded-lg font-mono text-xs focus:outline-none focus:border-teal-600"
                  required
                />
              </div>

              {configError && (
                <div className="p-2.5 bg-red-50 text-red-700 border border-red-200 rounded-lg flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{configError}</span>
                </div>
              )}

              {configSuccess && (
                <div className="p-2.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                  <span>{configSuccess}</span>
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2 border-t border-[#e9edef]">
                <button
                  type="button"
                  onClick={() => setActiveConfigModal(null)}
                  className="px-4 py-2 border border-[#d1d7db] text-[#54656f] rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={configSaving}
                  className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white font-semibold rounded-lg flex items-center gap-1.5 transition disabled:opacity-50"
                >
                  {configSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
                  <span>{configSaving ? 'Saving...' : 'Save & Connect Telephony'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── CONFIG MODAL 5: DIRECT NPCI UPI ── */}
      {activeConfigModal === 'upicall' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-xl w-full p-6 border border-[#e9edef] space-y-4">
            <div className="flex items-center justify-between border-b border-[#e9edef] pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600">
                  <QrCode className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-[#111b21]">Configure Direct NPCI UPI (0% Fee)</h3>
                  <p className="text-[11px] text-[#54656f]">Collect payments with 0% gateway commission direct to your bank</p>
                </div>
              </div>
              <button onClick={() => setActiveConfigModal(null)} className="p-1 rounded-full text-[#54656f] hover:bg-[#e9edef]">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveUpiConfig} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-[#111b21] block mb-1">Merchant UPI VPA (Virtual Payment Address)</label>
                <input
                  type="text"
                  placeholder="e.g. tharo.clinic@icici or 9876543210@paytm"
                  value={upiVpa}
                  onChange={e => setUpiVpa(e.target.value)}
                  className="w-full px-3 py-2 border border-[#d1d7db] rounded-lg font-mono text-xs focus:outline-none focus:border-amber-600"
                  required
                />
              </div>

              <div>
                <label className="font-semibold text-[#111b21] block mb-1">Payee Display Name</label>
                <input
                  type="text"
                  placeholder="e.g. Tharo Dental Care"
                  value={upiPayee}
                  onChange={e => setUpiPayee(e.target.value)}
                  className="w-full px-3 py-2 border border-[#d1d7db] rounded-lg text-xs focus:outline-none focus:border-amber-600"
                  required
                />
              </div>

              {configError && (
                <div className="p-2.5 bg-red-50 text-red-700 border border-red-200 rounded-lg flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{configError}</span>
                </div>
              )}

              {configSuccess && (
                <div className="p-2.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                  <span>{configSuccess}</span>
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2 border-t border-[#e9edef]">
                <button
                  type="button"
                  onClick={() => setActiveConfigModal(null)}
                  className="px-4 py-2 border border-[#d1d7db] text-[#54656f] rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={configSaving}
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded-lg flex items-center gap-1.5 transition disabled:opacity-50"
                >
                  {configSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
                  <span>{configSaving ? 'Saving...' : 'Save UPI Settings'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          TEST MODALS (FUNCTIONAL SIMULATORS)
          ════════════════════════════════════════════════════════════════════════ */}

      {/* ── TEST MODAL 1: RAZORPAY PAYMENT LINK ── */}
      {activeTestModal === 'razorpay' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 border border-[#e9edef] space-y-4">
            <div className="flex items-center justify-between border-b border-[#e9edef] pb-3">
              <div className="flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-indigo-600" />
                <h3 className="font-bold text-sm text-[#111b21]">Generate Razorpay Payment Link</h3>
              </div>
              <button onClick={() => setActiveTestModal(null)} className="p-1 rounded-full text-[#54656f] hover:bg-[#e9edef]">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleGenerateRazorpayLink} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-[#111b21] block mb-1">Amount (INR ₹)</label>
                <input
                  type="number"
                  value={rzpAmount}
                  onChange={e => setRzpAmount(e.target.value)}
                  className="w-full px-3 py-2 border border-[#d1d7db] rounded-lg focus:outline-none focus:border-[#008069]"
                  required
                />
              </div>
              <div>
                <label className="font-semibold text-[#111b21] block mb-1">Service / Payment Description</label>
                <input
                  type="text"
                  value={rzpDesc}
                  onChange={e => setRzpDesc(e.target.value)}
                  className="w-full px-3 py-2 border border-[#d1d7db] rounded-lg focus:outline-none focus:border-[#008069]"
                  required
                />
              </div>
              <div>
                <label className="font-semibold text-[#111b21] block mb-1">Customer Phone (WhatsApp)</label>
                <input
                  type="text"
                  value={rzpPhone}
                  onChange={e => setRzpPhone(e.target.value)}
                  className="w-full px-3 py-2 border border-[#d1d7db] rounded-lg focus:outline-none focus:border-[#008069]"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTestModal(null)}
                  className="px-4 py-2 border border-[#d1d7db] text-[#54656f] rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={rzpLoading}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg flex items-center gap-1.5 transition disabled:opacity-50"
                >
                  {rzpLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  <span>{rzpLoading ? 'Generating...' : 'Generate Razorpay Link'}</span>
                </button>
              </div>
            </form>

            {rzpResult && (
              <div className="p-3 bg-indigo-50/60 border border-indigo-200 rounded-lg space-y-2 text-xs">
                {rzpResult.error ? (
                  <div className="text-red-600 font-semibold">{rzpResult.error}</div>
                ) : (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-indigo-900">Payment Link Generated:</span>
                      <button
                        onClick={() => copyToClipboard(rzpResult.shortUrl, 'rzp_link')}
                        className="text-indigo-600 hover:text-indigo-800 font-semibold flex items-center gap-1"
                      >
                        {copiedText === 'rzp_link' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedText === 'rzp_link' ? 'Copied!' : 'Copy Link'}</span>
                      </button>
                    </div>
                    <div className="p-2 bg-white rounded border border-indigo-100 font-mono text-[11px] truncate text-[#111b21]">
                      {rzpResult.shortUrl}
                    </div>
                    <div className="text-[11px] text-[#54656f]">
                      Status: <span className="font-bold text-emerald-700">{rzpResult.status}</span> | ID: {rzpResult.paymentLinkId}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── TEST MODAL 2: STRIPE TEST CHECKOUT ── */}
      {activeTestModal === 'stripe' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 border border-[#e9edef] space-y-4">
            <div className="flex items-center justify-between border-b border-[#e9edef] pb-3">
              <div className="flex items-center gap-2">
                <Globe className="w-5 h-5 text-purple-600" />
                <h3 className="font-bold text-sm text-[#111b21]">Generate Stripe Global Checkout</h3>
              </div>
              <button onClick={() => setActiveTestModal(null)} className="p-1 rounded-full text-[#54656f] hover:bg-[#e9edef]">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleGenerateStripeSession} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-[#111b21] block mb-1">Amount</label>
                  <input
                    type="number"
                    value={stripeAmount}
                    onChange={e => setStripeAmount(e.target.value)}
                    className="w-full px-3 py-2 border border-[#d1d7db] rounded-lg focus:outline-none focus:border-[#008069]"
                    required
                  />
                </div>
                <div>
                  <label className="font-semibold text-[#111b21] block mb-1">Currency</label>
                  <select
                    value={stripeCurrency}
                    onChange={e => setStripeCurrency(e.target.value)}
                    className="w-full px-3 py-2 border border-[#d1d7db] rounded-lg focus:outline-none focus:border-[#008069] bg-white uppercase"
                  >
                    <option value="usd">USD ($)</option>
                    <option value="inr">INR (₹)</option>
                    <option value="eur">EUR (€)</option>
                    <option value="gbp">GBP (£)</option>
                    <option value="aed">AED (د.إ)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="font-semibold text-[#111b21] block mb-1">Package / Service Title</label>
                <input
                  type="text"
                  value={stripeTitle}
                  onChange={e => setStripeTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-[#d1d7db] rounded-lg focus:outline-none focus:border-[#008069]"
                  required
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTestModal(null)}
                  className="px-4 py-2 border border-[#d1d7db] text-[#54656f] rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={stripeLoading}
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-semibold rounded-lg flex items-center gap-1.5 transition disabled:opacity-50"
                >
                  {stripeLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  <span>{stripeLoading ? 'Creating...' : 'Create Stripe Session'}</span>
                </button>
              </div>
            </form>

            {stripeResult && (
              <div className="p-3 bg-purple-50/60 border border-purple-200 rounded-lg space-y-2 text-xs">
                {stripeResult.error ? (
                  <div className="text-red-600 font-semibold">{stripeResult.error}</div>
                ) : (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-purple-900">Checkout Session Created:</span>
                      <button
                        onClick={() => copyToClipboard(stripeResult.url, 'stripe_link')}
                        className="text-purple-600 hover:text-purple-800 font-semibold flex items-center gap-1"
                      >
                        {copiedText === 'stripe_link' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedText === 'stripe_link' ? 'Copied!' : 'Copy URL'}</span>
                      </button>
                    </div>
                    <div className="p-2 bg-white rounded border border-purple-100 font-mono text-[11px] truncate text-[#111b21]">
                      {stripeResult.url}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── TEST MODAL 3: META CAPI TEST EVENT ── */}
      {activeTestModal === 'capi' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 border border-[#e9edef] space-y-4">
            <div className="flex items-center justify-between border-b border-[#e9edef] pb-3">
              <div className="flex items-center gap-2">
                <Target className="w-5 h-5 text-blue-600" />
                <h3 className="font-bold text-sm text-[#111b21]">Dispatch Meta CAPI Closed-Loop Event</h3>
              </div>
              <button onClick={() => setActiveTestModal(null)} className="p-1 rounded-full text-[#54656f] hover:bg-[#e9edef]">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleDispatchCAPI} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-[#111b21] block mb-1">Conversion Event Name</label>
                  <select
                    value={capiEvent}
                    onChange={e => setCapiEvent(e.target.value)}
                    className="w-full px-3 py-2 border border-[#d1d7db] rounded-lg focus:outline-none focus:border-[#008069] bg-white font-semibold"
                  >
                    <option value="Lead">Lead (Form Acknowledged)</option>
                    <option value="QualifiedLead">QualifiedLead (CRM Qualified - 24% Lower CPL)</option>
                    <option value="Purchase">Purchase (Payment Captured)</option>
                    <option value="Schedule">Schedule (Appointment Booked)</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-[#111b21] block mb-1">Conversion Value (₹)</label>
                  <input
                    type="number"
                    value={capiValue}
                    onChange={e => setCapiValue(e.target.value)}
                    className="w-full px-3 py-2 border border-[#d1d7db] rounded-lg focus:outline-none focus:border-[#008069]"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-[#111b21] block mb-1">Customer Phone (SHA-256 Hashed by Kernel)</label>
                <input
                  type="text"
                  value={capiPhone}
                  onChange={e => setCapiPhone(e.target.value)}
                  className="w-full px-3 py-2 border border-[#d1d7db] rounded-lg focus:outline-none focus:border-[#008069]"
                  required
                />
              </div>

              <div>
                <label className="font-semibold text-[#111b21] block mb-1">
                  Meta Leadgen ID (For 100% Match Rate)
                </label>
                <input
                  type="text"
                  value={capiLeadId}
                  onChange={e => setCapiLeadId(e.target.value)}
                  className="w-full px-3 py-2 border border-[#d1d7db] rounded-lg focus:outline-none focus:border-[#008069] font-mono text-[11px]"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTestModal(null)}
                  className="px-4 py-2 border border-[#d1d7db] text-[#54656f] rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={capiLoading}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg flex items-center gap-1.5 transition disabled:opacity-50"
                >
                  {capiLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  <span>{capiLoading ? 'Sending CAPI Event...' : 'Send Event to Meta'}</span>
                </button>
              </div>
            </form>

            {capiResult && (
              <div className="p-3 bg-blue-50/60 border border-blue-200 rounded-lg space-y-1 text-xs">
                {capiResult.error ? (
                  <div className="text-red-600 font-semibold">{capiResult.error}</div>
                ) : (
                  <>
                    <div className="font-bold text-emerald-700 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>Meta Conversions API Event Received Successfully!</span>
                    </div>
                    <div className="text-[11px] text-[#54656f]">
                      Event: <span className="font-semibold text-[#111b21]">{capiEvent}</span> | Match Source: <span className="font-semibold text-[#111b21]">System Generated (lead_id)</span>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── TEST MODAL 4: TELEPHONY TEST SIMULATOR ── */}
      {activeTestModal === 'telephony' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 border border-[#e9edef] space-y-4">
            <div className="flex items-center justify-between border-b border-[#e9edef] pb-3">
              <div className="flex items-center gap-2">
                <PhoneCall className="w-5 h-5 text-teal-600" />
                <h3 className="font-bold text-sm text-[#111b21]">Simulate Telephony & WhatsApp Calling</h3>
              </div>
              <button onClick={() => setActiveTestModal(null)} className="p-1 rounded-full text-[#54656f] hover:bg-[#e9edef]">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleTriggerTelephony} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-[#111b21] block mb-1">Calling Scenario / Strategy</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setCallType('whatsapp_button')}
                    className={`p-2.5 rounded-lg border text-left transition ${
                      callType === 'whatsapp_button'
                        ? 'border-[#008069] bg-[#008069]/5 font-semibold text-[#008069]'
                        : 'border-[#d1d7db] bg-white text-[#54656f]'
                    }`}
                  >
                    <div className="font-bold">WhatsApp Call Button</div>
                    <div className="text-[10px] text-[#54656f]">₹0 Inbound VoIP Call</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCallType('outbound_twilio')}
                    className={`p-2.5 rounded-lg border text-left transition ${
                      callType === 'outbound_twilio'
                        ? 'border-[#008069] bg-[#008069]/5 font-semibold text-[#008069]'
                        : 'border-[#d1d7db] bg-white text-[#54656f]'
                    }`}
                  >
                    <div className="font-bold">Twilio Voice Call</div>
                    <div className="text-[10px] text-[#54656f]">₹0.85/min Outbound</div>
                  </button>
                </div>
              </div>

              <div>
                <label className="font-semibold text-[#111b21] block mb-1">Target Phone Number</label>
                <input
                  type="text"
                  value={telephonyPhone}
                  onChange={e => setTelephonyPhone(e.target.value)}
                  className="w-full px-3 py-2 border border-[#d1d7db] rounded-lg focus:outline-none focus:border-[#008069]"
                  required
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTestModal(null)}
                  className="px-4 py-2 border border-[#d1d7db] text-[#54656f] rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={telephonyLoading}
                  className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white font-semibold rounded-lg flex items-center gap-1.5 transition disabled:opacity-50"
                >
                  {telephonyLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Phone className="w-3.5 h-3.5" />}
                  <span>{telephonyLoading ? 'Dispatching Call...' : 'Execute Call Action'}</span>
                </button>
              </div>
            </form>

            {telephonyResult && (
              <div className={`p-3 rounded-lg space-y-1 text-xs border ${
                telephonyResult.error
                  ? 'bg-red-50 border-red-200 text-red-700'
                  : 'bg-teal-50/60 border-teal-200 text-teal-900'
              }`}>
                {telephonyResult.error ? (
                  <div className="space-y-1.5">
                    <div className="font-semibold flex items-start gap-1.5">
                      <AlertCircle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
                      <span>{telephonyResult.error}</span>
                    </div>
                    {callType === 'whatsapp_button' && (
                      telephonyResult.error.toLowerCase().includes('not registered on whatsapp') ||
                      telephonyResult.error.toLowerCase().includes('not on whatsapp')
                    ) && (
                      <div className="pt-1 border-t border-red-200 flex items-center justify-between">
                        <span className="text-[11px] text-red-600">Switch to Twilio carrier PSTN call:</span>
                        <button
                          type="button"
                          onClick={() => {
                            setCallType('outbound_twilio');
                            setTelephonyResult(null);
                          }}
                          className="px-2 py-0.5 rounded bg-red-600 hover:bg-red-700 text-white font-semibold text-[10px]"
                        >
                          Switch to Twilio Voice
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="font-bold text-teal-900 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>Calling Action Executed!</span>
                    </div>
                    <div className="text-[11px] text-[#54656f]">
                      Method: <span className="font-semibold text-[#111b21]">{callType === 'whatsapp_button' ? 'WhatsApp Interactive Call Button' : 'Twilio Outbound Trunk'}</span>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
