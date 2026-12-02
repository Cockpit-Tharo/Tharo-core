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
  Globe,
  Settings,
  Key,
  Eye,
  EyeOff,
  Lock,
  AlertCircle,
  ArrowLeft
} from 'lucide-react';
import {
  ReModal,
  RE_INPUT,
  RE_BTN_PRIMARY,
  RE_BTN_SECONDARY
} from '@/components/real_estate/shared/RealEstatePrimitives';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';

interface ConnectorsViewProps {
  tenant: Tenant | null;
}

type CategoryFilter = 'all' | 'payments' | 'marketing' | 'voice';
type ConnectorId = 'razorpay' | 'stripe' | 'capi' | 'telephony' | 'upicall';

export const ConnectorsView: React.FC<ConnectorsViewProps> = ({ tenant }) => {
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
    plivoConfigured: true,
    didActive: false,
    whatsappVoipEnabled: false,
    phoneNumber: '+91 80 4568 0000'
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
  const [callType, setCallType] = useState<'outbound_twilio' | 'whatsapp_button'>('outbound_twilio');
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
        const res = await apiClient('/api/telephony/call', {
          method: 'POST',
          body: JSON.stringify({
            tenantId: tenant?.id,
            toPhone: telephonyPhone,
            contactName: 'Test Contact',
            provider: telephonyStatus?.plivoConfigured ? 'plivo' : undefined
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
      badge:
        telephonyStatus?.plivoConfigured || telephonyStatus?.didActive
          ? 'Plivo India Active'
          : telephonyStatus?.twilioConfigured
          ? 'Fallback Active'
          : 'Setup Required',
      badgeActive: !!(telephonyStatus?.plivoConfigured || telephonyStatus?.didActive || telephonyStatus?.twilioConfigured),
      icon: <PhoneCall className="w-5 h-5 text-teal-600" />,
      iconBg: 'bg-teal-50/90 dark:bg-teal-950/40 border border-teal-150/60 dark:border-teal-800/60 text-teal-600 dark:text-teal-400',
      tagline: 'Plivo India +91 Browser Dialer (₹279/mo + ₹400 Setup · 70m included) with Soniox & Gemini 3.1 AI notes.',
      specs: ['+91 Cloud WebRTC', 'Soniox + Gemini AI', '12 Cr/min Calling Balance'],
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
      {/* ── SUB-HEADER: SEGMENTED HIERARCHY ── */}
      <div className="px-5 md:px-8 pt-5 pb-3 shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/70 dark:border-white/[0.08]">
        <SalonSegmentedControl
          layoutId="connectors-category-filter"
          compact={false}
          ariaLabel="Filter connectors by category"
          value={activeCategory}
          onChange={(val) => setActiveCategory(val as CategoryFilter)}
          options={[
            { value: 'all', label: 'All Pipes' },
            { value: 'payments', label: 'Payments & Gateways' },
            { value: 'marketing', label: 'Marketing & CAPI' },
            { value: 'voice', label: 'Telephony & Voice' }
          ]}
        />

        <span className="text-[11.5px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums">
          5 Encrypted Integrations
        </span>
      </div>

      {/* ── BENTO GRID ── */}
      <div className="p-5 md:p-8 max-w-6xl w-full mx-auto flex-1">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4.5">
          {filteredConnectors.map((connector) => (
            <div
              key={connector.id}
              className="bg-white/95 dark:bg-[#14161c]/95 rounded-2xl border border-slate-200/80 dark:border-white/[0.09] p-5 shadow-2xs flex flex-col justify-between space-y-4 transition-colors"
            >
              <div className="space-y-3.5">
                {/* 1. Top Squircle Icon & Title Row */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${connector.iconBg}`}>
                      {connector.icon}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-semibold text-sm text-slate-900 dark:text-zinc-100 leading-snug whitespace-normal break-words">
                        {connector.name}
                      </h3>
                      <div className={`text-[11px] font-medium mt-0.5 ${connector.badgeActive ? 'text-[#0f766e] dark:text-teal-400' : 'text-amber-700 dark:text-amber-400'}`}>
                        {connector.badge}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. Clear Description */}
                <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed min-h-[34px]">
                  {connector.tagline}
                </p>

                {/* 3. Spec Metadata */}
                <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 pt-1">
                  {connector.specs.join(' · ')}
                </div>
              </div>

              {/* 4. Action Bar */}
              <div className="pt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={connector.onConfigure}
                  className={RE_BTN_PRIMARY}
                >
                  <Key className="w-3.5 h-3.5" />
                  <span>Configure</span>
                </button>

                <button
                  type="button"
                  onClick={connector.onTest}
                  className={RE_BTN_SECONDARY}
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#0f766e] dark:text-teal-400" />
                  <span>{connector.actionLabel}</span>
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
      <ReModal
        open={activeConfigModal === 'razorpay'}
        onClose={() => setActiveConfigModal(null)}
        title="Configure Razorpay Integration"
        subtitle="Connect your business Razorpay merchant account"
        maxWidthClass="max-w-xl"
        footer={
          <>
            <button type="button" onClick={() => setActiveConfigModal(null)} className={RE_BTN_SECONDARY}>
              Cancel
            </button>
            <button type="submit" form="connector-rzp-form" disabled={configSaving} className={RE_BTN_PRIMARY}>
              {configSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
              <span>{configSaving ? 'Saving' : 'Save & Connect Razorpay'}</span>
            </button>
          </>
        }
      >
        <div className="space-y-4 text-xs">
          {/* Step-by-step Setup Guide */}
          <div className="p-3 bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.10] rounded-xl space-y-1.5 text-slate-800 dark:text-zinc-200">
            <div className="font-semibold flex items-center gap-1">
              <span>Setup Guide:</span>
              <a
                href="https://dashboard.razorpay.com/app/keys"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-0.5 text-[#0f766e] dark:text-teal-400 underline font-semibold ml-1"
              >
                <span>Open Razorpay API Keys</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <ol className="list-decimal pl-4 space-y-0.5 text-[11px] text-slate-600 dark:text-zinc-400">
              <li>Log in to Razorpay Dashboard &gt; Settings &gt; API Keys &gt; Generate Key.</li>
              <li>Copy <strong>Key ID</strong> and <strong>Key Secret</strong> into the fields below.</li>
              <li>Go to Webhooks &gt; Add New Webhook. Paste the Webhook URL below and select: <code>payment_link.paid</code>, <code>order.paid</code>, <code>payment.captured</code>.</li>
            </ol>
          </div>

          {/* 1-Click Copy Webhook URL */}
          <div className="space-y-1">
            <label className="font-semibold text-slate-800 dark:text-zinc-200">Your Unique Webhook Endpoint</label>
            <div className="flex items-center gap-2">
              <div className="flex-1 p-2 bg-slate-100/80 dark:bg-white/[0.05] rounded-xl border border-slate-200/80 dark:border-white/[0.10] font-mono text-[11px] text-slate-900 dark:text-zinc-100 truncate">
                https://api.tharo.tech/api/payments/razorpay/webhook
              </div>
              <button
                type="button"
                onClick={() => copyToClipboard('https://api.tharo.tech/api/payments/razorpay/webhook', 'rzp_webhook')}
                className={RE_BTN_SECONDARY}
              >
                {copiedText === 'rzp_webhook' ? <Check className="w-3.5 h-3.5 text-[#0f766e] dark:text-teal-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedText === 'rzp_webhook' ? 'Copied' : 'Copy URL'}</span>
              </button>
            </div>
          </div>

          {/* Form */}
          <form id="connector-rzp-form" onSubmit={handleSaveRazorpayConfig} className="space-y-3 pt-1">
            <div>
              <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1">Razorpay Key ID</label>
              <input
                type="text"
                placeholder="rzp_live_key"
                value={rzpConfigKeyId}
                onChange={e => setRzpConfigKeyId(e.target.value)}
                className={`${RE_INPUT} font-mono`}
                required
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-slate-800 dark:text-zinc-200">Razorpay Key Secret</label>
                <button
                  type="button"
                  onClick={() => setShowRzpSecret(!showRzpSecret)}
                  className="text-[11px] text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white flex items-center gap-1 cursor-pointer"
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
                className={`${RE_INPUT} font-mono`}
                required
              />
            </div>

            <div>
              <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1">Webhook Secret (HMAC-SHA256)</label>
              <input
                type="text"
                placeholder="Enter secret set in Razorpay webhook settings"
                value={rzpConfigWebhookSecret}
                onChange={e => setRzpConfigWebhookSecret(e.target.value)}
                className={`${RE_INPUT} font-mono`}
              />
            </div>

            {configError && (
              <div className="p-2.5 bg-amber-50/80 dark:bg-amber-950/25 text-amber-800 dark:text-amber-300 border border-amber-300/70 dark:border-amber-500/35 rounded-xl flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{configError}</span>
              </div>
            )}

            {configSuccess && (
              <div className="p-2.5 bg-white/85 dark:bg-white/[0.06] text-slate-800 dark:text-zinc-100 border border-emerald-300/70 dark:border-teal-500/35 rounded-xl flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-[#0f766e] dark:text-teal-400" />
                <span>{configSuccess}</span>
              </div>
            )}
          </form>
        </div>
      </ReModal>

      {/* ── CONFIG MODAL 2: STRIPE ── */}
      <ReModal
        open={activeConfigModal === 'stripe'}
        onClose={() => setActiveConfigModal(null)}
        title="Configure Stripe Global Payments"
        subtitle="Connect international credit cards and Apple Pay checkout"
        maxWidthClass="max-w-xl"
        footer={
          <>
            <button type="button" onClick={() => setActiveConfigModal(null)} className={RE_BTN_SECONDARY}>
              Cancel
            </button>
            <button type="submit" form="connector-stripe-form" disabled={configSaving} className={RE_BTN_PRIMARY}>
              {configSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
              <span>{configSaving ? 'Saving' : 'Save & Connect Stripe'}</span>
            </button>
          </>
        }
      >
        <div className="space-y-4 text-xs">
          {/* Step-by-step Setup Guide */}
          <div className="p-3 bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.10] rounded-xl space-y-1.5 text-slate-800 dark:text-zinc-200">
            <div className="font-semibold flex items-center gap-1">
              <span>Setup Guide:</span>
              <a
                href="https://dashboard.stripe.com/apikeys"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-0.5 text-[#0f766e] dark:text-teal-400 underline font-semibold ml-1"
              >
                <span>Open Stripe API Keys</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <ol className="list-decimal pl-4 space-y-0.5 text-[11px] text-slate-600 dark:text-zinc-400">
              <li>Log in to Stripe Dashboard &gt; Developers &gt; API Keys.</li>
              <li>Copy <strong>Publishable key</strong> (<code>pk_live</code>) and <strong>Secret key</strong> (<code>sk_live</code>).</li>
              <li>Under Developers &gt; Webhooks, create an endpoint using the URL below and subscribe to: <code>checkout.session.completed</code>, <code>payment_intent.succeeded</code>.</li>
            </ol>
          </div>

          {/* 1-Click Copy Webhook URL */}
          <div className="space-y-1">
            <label className="font-semibold text-slate-800 dark:text-zinc-200">Your Stripe Webhook Endpoint</label>
            <div className="flex items-center gap-2">
              <div className="flex-1 p-2 bg-slate-100/80 dark:bg-white/[0.05] rounded-xl border border-slate-200/80 dark:border-white/[0.10] font-mono text-[11px] text-slate-900 dark:text-zinc-100 truncate">
                https://api.tharo.tech/api/payments/stripe/webhook
              </div>
              <button
                type="button"
                onClick={() => copyToClipboard('https://api.tharo.tech/api/payments/stripe/webhook', 'stripe_webhook')}
                className={RE_BTN_SECONDARY}
              >
                {copiedText === 'stripe_webhook' ? <Check className="w-3.5 h-3.5 text-[#0f766e] dark:text-teal-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedText === 'stripe_webhook' ? 'Copied' : 'Copy URL'}</span>
              </button>
            </div>
          </div>

          {/* Form */}
          <form id="connector-stripe-form" onSubmit={handleSaveStripeConfig} className="space-y-3 pt-1">
            <div>
              <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1">Stripe Publishable Key</label>
              <input
                type="text"
                placeholder="pk_live_key"
                value={stripePublishableKey}
                onChange={e => setStripePublishableKey(e.target.value)}
                className={`${RE_INPUT} font-mono`}
                required
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-slate-800 dark:text-zinc-200">Stripe Secret Key</label>
                <button
                  type="button"
                  onClick={() => setShowStripeSecret(!showStripeSecret)}
                  className="text-[11px] text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  {showStripeSecret ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  <span>{showStripeSecret ? 'Hide' : 'Show'}</span>
                </button>
              </div>
              <input
                type={showStripeSecret ? 'text' : 'password'}
                placeholder="sk_live_key"
                value={stripeSecretKey}
                onChange={e => setStripeSecretKey(e.target.value)}
                className={`${RE_INPUT} font-mono`}
                required
              />
            </div>

            <div>
              <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1">Signing Secret (whsec)</label>
              <input
                type="text"
                placeholder="whsec_signing_key"
                value={stripeWebhookSecret}
                onChange={e => setStripeWebhookSecret(e.target.value)}
                className={`${RE_INPUT} font-mono`}
              />
            </div>

            {configError && (
              <div className="p-2.5 bg-amber-50/80 dark:bg-amber-950/25 text-amber-800 dark:text-amber-300 border border-amber-300/70 dark:border-amber-500/35 rounded-xl flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{configError}</span>
              </div>
            )}

            {configSuccess && (
              <div className="p-2.5 bg-white/85 dark:bg-white/[0.06] text-slate-800 dark:text-zinc-100 border border-emerald-300/70 dark:border-teal-500/35 rounded-xl flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-[#0f766e] dark:text-teal-400" />
                <span>{configSuccess}</span>
              </div>
            )}
          </form>
        </div>
      </ReModal>

      {/* ── CONFIG MODAL 3: META ADS & CAPI ── */}
      <ReModal
        open={activeConfigModal === 'capi'}
        onClose={() => setActiveConfigModal(null)}
        title="Configure Meta Ads & Conversions API (CAPI)"
        subtitle="Enable <5s speed-to-lead and 24% lower CPL feedback loop"
        maxWidthClass="max-w-xl"
        footer={
          <>
            <button type="button" onClick={() => setActiveConfigModal(null)} className={RE_BTN_SECONDARY}>
              Cancel
            </button>
            <button type="submit" form="connector-capi-form" disabled={configSaving} className={RE_BTN_PRIMARY}>
              {configSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
              <span>{configSaving ? 'Saving' : 'Save & Connect Meta CAPI'}</span>
            </button>
          </>
        }
      >
        <div className="space-y-4 text-xs">
          {/* Guide */}
          <div className="p-3 bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.10] rounded-xl space-y-1.5 text-slate-800 dark:text-zinc-200">
            <div className="font-semibold flex items-center gap-1">
              <span>Meta Setup Guide:</span>
              <a
                href="https://business.facebook.com/events_manager2"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-0.5 text-[#0f766e] dark:text-teal-400 underline font-semibold ml-1"
              >
                <span>Open Meta Events Manager</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <ol className="list-decimal pl-4 space-y-0.5 text-[11px] text-slate-600 dark:text-zinc-400">
              <li>Go to Events Manager &gt; Data Sources &gt; Select your Pixel &gt; Settings.</li>
              <li>Under <strong>Conversions API</strong>, click <em>Generate access token</em>.</li>
              <li>In Meta App Dashboard &gt; Webhooks &gt; Leadgen, subscribe to: <code>leadgen</code> using the endpoint and token below.</li>
            </ol>
          </div>

          {/* Webhook URLs */}
          <div className="space-y-2">
            <div>
              <label className="font-semibold text-slate-800 dark:text-zinc-200">Lead Ads Webhook URL</label>
              <div className="flex items-center gap-2 mt-1">
                <div className="flex-1 p-2 bg-slate-100/80 dark:bg-white/[0.05] rounded-xl border border-slate-200/80 dark:border-white/[0.10] font-mono text-[11px] text-slate-900 dark:text-zinc-100 truncate">
                  https://api.tharo.tech/api/meta-ads/webhook
                </div>
                <button
                  type="button"
                  onClick={() => copyToClipboard('https://api.tharo.tech/api/meta-ads/webhook', 'meta_webhook')}
                  className={RE_BTN_SECONDARY}
                >
                  {copiedText === 'meta_webhook' ? <Check className="w-3.5 h-3.5 text-[#0f766e] dark:text-teal-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedText === 'meta_webhook' ? 'Copied' : 'Copy URL'}</span>
                </button>
              </div>
            </div>

            <div>
              <label className="font-semibold text-slate-800 dark:text-zinc-200">Webhook Verify Token</label>
              <div className="flex items-center gap-2 mt-1">
                <div className="flex-1 p-2 bg-slate-100/80 dark:bg-white/[0.05] rounded-xl border border-slate-200/80 dark:border-white/[0.10] font-mono text-[11px] text-slate-900 dark:text-zinc-100">
                  tharo_meta_verify_token_secure
                </div>
                <button
                  type="button"
                  onClick={() => copyToClipboard('tharo_meta_verify_token_secure', 'meta_token')}
                  className={RE_BTN_SECONDARY}
                >
                  {copiedText === 'meta_token' ? <Check className="w-3.5 h-3.5 text-[#0f766e] dark:text-teal-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedText === 'meta_token' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Form */}
          <form id="connector-capi-form" onSubmit={handleSaveMetaCapiConfig} className="space-y-3 pt-1">
            <div>
              <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1">Meta Pixel ID / Dataset ID</label>
              <input
                type="text"
                placeholder="e.g. 192830192830192"
                value={metaPixelId}
                onChange={e => setMetaPixelId(e.target.value)}
                className={`${RE_INPUT} font-mono`}
                required
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-slate-800 dark:text-zinc-200">Conversions API System User Access Token</label>
                <button
                  type="button"
                  onClick={() => setShowMetaToken(!showMetaToken)}
                  className="text-[11px] text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  {showMetaToken ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  <span>{showMetaToken ? 'Hide' : 'Show'}</span>
                </button>
              </div>
              <input
                type={showMetaToken ? 'text' : 'password'}
                placeholder="EAAG system token"
                value={metaAccessToken}
                onChange={e => setMetaAccessToken(e.target.value)}
                className={`${RE_INPUT} font-mono`}
                required
              />
            </div>

            <div>
              <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1">Test Event Code (Optional, for Live Diagnostics)</label>
              <input
                type="text"
                placeholder="e.g. TEST12345"
                value={metaTestCode}
                onChange={e => setMetaTestCode(e.target.value)}
                className={`${RE_INPUT} font-mono`}
              />
            </div>

            {configError && (
              <div className="p-2.5 bg-amber-50/80 dark:bg-amber-950/25 text-amber-800 dark:text-amber-300 border border-amber-300/70 dark:border-amber-500/35 rounded-xl flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{configError}</span>
              </div>
            )}

            {configSuccess && (
              <div className="p-2.5 bg-white/85 dark:bg-white/[0.06] text-slate-800 dark:text-zinc-100 border border-emerald-300/70 dark:border-teal-500/35 rounded-xl flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-[#0f766e] dark:text-teal-400" />
                <span>{configSuccess}</span>
              </div>
            )}
          </form>
        </div>
      </ReModal>

      {/* ── CONFIG MODAL 4: TELEPHONY & INDIA CALLING ── */}
      <ReModal
        open={activeConfigModal === 'telephony'}
        onClose={() => setActiveConfigModal(null)}
        title="Configure Telephony & India Calling"
        subtitle="Plivo India PSTN & Browser WebRTC (+91 Calling Line) + optional BYO fallback"
        maxWidthClass="max-w-xl"
        footer={
          <>
            <button type="button" onClick={() => setActiveConfigModal(null)} className={RE_BTN_SECONDARY}>
              Cancel
            </button>
            <button type="submit" form="connector-telephony-form" disabled={configSaving} className={RE_BTN_PRIMARY}>
              {configSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
              <span>{configSaving ? 'Saving' : 'Save & Connect Telephony'}</span>
            </button>
          </>
        }
      >
        <div className="space-y-4 text-xs">
          {/* Plivo India Primary Summary */}
          <div className="p-3 bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.10] rounded-xl space-y-1.5 text-slate-800 dark:text-zinc-200">
            <div className="font-semibold">India Managed Calling Line (Primary Dialer)</div>
            <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-600 dark:text-zinc-400 tabular-nums">
              <li><strong>Dedicated +91 Line:</strong> ₹279/mo rental + ₹400 one-time KYC setup · includes 840 Calling Credits (70 mins/mo @ 12 Cr/min).</li>
              <li><strong>AI Pipeline:</strong> Free native call recording + Soniox STT + Gemini 3.1 Flash-Lite speaker resolution.</li>
              <li><strong>Special Numbers (1800 Toll-Free, 140 Telemarketing, 1600 BFSI):</strong> Custom Request Only.</li>
            </ul>
          </div>

          {/* Optional BYO Fallback Guide */}
          <div className="p-3 bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.10] rounded-xl space-y-1.5 text-slate-800 dark:text-zinc-200">
            <div className="font-semibold flex items-center gap-1">
              <span>Optional Fallback Credentials:</span>
              <a
                href="https://console.twilio.com"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-0.5 text-[#0f766e] dark:text-teal-400 underline font-semibold ml-1"
              >
                <span>Open Console</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <ol className="list-decimal pl-4 space-y-0.5 text-[11px] text-slate-600 dark:text-zinc-400">
              <li>Optional: Copy Account SID &amp; Auth Token from your provider dashboard.</li>
              <li>Assign a Voice-enabled caller ID only if overriding your managed +91 line.</li>
            </ol>
          </div>

          {/* Form */}
          <form id="connector-telephony-form" onSubmit={handleSaveTelephonyConfig} className="space-y-3 pt-1">
            <div>
              <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1">Account SID</label>
              <input
                type="text"
                placeholder="AC account sid"
                value={twilioSid}
                onChange={e => setTwilioSid(e.target.value)}
                className={`${RE_INPUT} font-mono`}
                required
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-slate-800 dark:text-zinc-200">Auth Token</label>
                <button
                  type="button"
                  onClick={() => setShowTwilioToken(!showTwilioToken)}
                  className="text-[11px] text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white flex items-center gap-1 cursor-pointer"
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
                className={`${RE_INPUT} font-mono`}
                required
              />
            </div>

            <div>
              <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1">Outbound Caller ID / Phone Number</label>
              <input
                type="text"
                placeholder="+91 80 4568 0000"
                value={twilioPhoneNum}
                onChange={e => setTwilioPhoneNum(e.target.value)}
                className={`${RE_INPUT} font-mono`}
                required
              />
            </div>

            {configError && (
              <div className="p-2.5 bg-amber-50/80 dark:bg-amber-950/25 text-amber-800 dark:text-amber-300 border border-amber-300/70 dark:border-amber-500/35 rounded-xl flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{configError}</span>
              </div>
            )}

            {configSuccess && (
              <div className="p-2.5 bg-white/85 dark:bg-white/[0.06] text-slate-800 dark:text-zinc-100 border border-emerald-300/70 dark:border-teal-500/35 rounded-xl flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-[#0f766e] dark:text-teal-400" />
                <span>{configSuccess}</span>
              </div>
            )}
          </form>
        </div>
      </ReModal>

      {/* ── CONFIG MODAL 5: DIRECT NPCI UPI ── */}
      <ReModal
        open={activeConfigModal === 'upicall'}
        onClose={() => setActiveConfigModal(null)}
        title="Configure Direct NPCI UPI (0% Fee)"
        subtitle="Collect payments with 0% gateway commission direct to your bank"
        maxWidthClass="max-w-xl"
        footer={
          <>
            <button type="button" onClick={() => setActiveConfigModal(null)} className={RE_BTN_SECONDARY}>
              Cancel
            </button>
            <button type="submit" form="connector-upi-form" disabled={configSaving} className={RE_BTN_PRIMARY}>
              {configSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
              <span>{configSaving ? 'Saving' : 'Save UPI Settings'}</span>
            </button>
          </>
        }
      >
        <form id="connector-upi-form" onSubmit={handleSaveUpiConfig} className="space-y-3 text-xs">
          <div>
            <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1">Merchant UPI VPA (Virtual Payment Address)</label>
            <input
              type="text"
              placeholder="e.g. tharo.clinic@icici or 9876543210@paytm"
              value={upiVpa}
              onChange={e => setUpiVpa(e.target.value)}
              className={`${RE_INPUT} font-mono`}
              required
            />
          </div>

          <div>
            <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1">Payee Display Name</label>
            <input
              type="text"
              placeholder="e.g. Tharo Dental Care"
              value={upiPayee}
              onChange={e => setUpiPayee(e.target.value)}
              className={RE_INPUT}
              required
            />
          </div>

          {configError && (
            <div className="p-2.5 bg-amber-50/80 dark:bg-amber-950/25 text-amber-800 dark:text-amber-300 border border-amber-300/70 dark:border-amber-500/35 rounded-xl flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{configError}</span>
            </div>
          )}

          {configSuccess && (
            <div className="p-2.5 bg-white/85 dark:bg-white/[0.06] text-slate-800 dark:text-zinc-100 border border-emerald-300/70 dark:border-teal-500/35 rounded-xl flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#0f766e] dark:text-teal-400" />
              <span>{configSuccess}</span>
            </div>
          )}
        </form>
      </ReModal>

      {/* ════════════════════════════════════════════════════════════════════════
          TEST MODALS (FUNCTIONAL SIMULATORS)
          ════════════════════════════════════════════════════════════════════════ */}

      {/* ── TEST MODAL 1: RAZORPAY PAYMENT LINK ── */}
      <ReModal
        open={activeTestModal === 'razorpay'}
        onClose={() => setActiveTestModal(null)}
        title="Generate Razorpay Payment Link"
        subtitle="Create a test payment link and inspect live status"
        maxWidthClass="max-w-lg"
        footer={
          <>
            <button type="button" onClick={() => setActiveTestModal(null)} className={RE_BTN_SECONDARY}>
              Cancel
            </button>
            <button type="submit" form="test-razorpay-form" disabled={rzpLoading} className={RE_BTN_PRIMARY}>
              {rzpLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>{rzpLoading ? 'Generating' : 'Generate Razorpay Link'}</span>
            </button>
          </>
        }
      >
        <div className="space-y-4 text-xs">
          <form id="test-razorpay-form" onSubmit={handleGenerateRazorpayLink} className="space-y-3">
            <div>
              <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1">Amount (INR ₹)</label>
              <input
                type="number"
                value={rzpAmount}
                onChange={e => setRzpAmount(e.target.value)}
                className={RE_INPUT}
                required
              />
            </div>
            <div>
              <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1">Service / Payment Description</label>
              <input
                type="text"
                value={rzpDesc}
                onChange={e => setRzpDesc(e.target.value)}
                className={RE_INPUT}
                required
              />
            </div>
            <div>
              <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1">Customer Phone (WhatsApp)</label>
              <input
                type="text"
                value={rzpPhone}
                onChange={e => setRzpPhone(e.target.value)}
                className={RE_INPUT}
              />
            </div>
          </form>

          {rzpResult && (
            <div className="p-3 bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.10] rounded-xl space-y-2">
              {rzpResult.error ? (
                <div className="text-amber-800 dark:text-amber-300 font-semibold">{rzpResult.error}</div>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900 dark:text-zinc-100">Payment Link Generated:</span>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(rzpResult.shortUrl, 'rzp_link')}
                      className="text-[#0f766e] dark:text-teal-400 font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      {copiedText === 'rzp_link' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedText === 'rzp_link' ? 'Copied' : 'Copy Link'}</span>
                    </button>
                  </div>
                  <div className="p-2 bg-white/90 dark:bg-[#14161c] rounded-lg border border-slate-200/80 dark:border-white/[0.10] font-mono text-[11px] truncate text-slate-900 dark:text-zinc-100">
                    {rzpResult.shortUrl}
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-zinc-400 tabular-nums">
                    Status: <span className="font-semibold text-[#0f766e] dark:text-teal-400">{rzpResult.status}</span> · ID: {rzpResult.paymentLinkId}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </ReModal>

      {/* ── TEST MODAL 2: STRIPE TEST CHECKOUT ── */}
      <ReModal
        open={activeTestModal === 'stripe'}
        onClose={() => setActiveTestModal(null)}
        title="Generate Stripe Global Checkout"
        subtitle="Create an international checkout session in any supported currency"
        maxWidthClass="max-w-lg"
        footer={
          <>
            <button type="button" onClick={() => setActiveTestModal(null)} className={RE_BTN_SECONDARY}>
              Cancel
            </button>
            <button type="submit" form="test-stripe-form" disabled={stripeLoading} className={RE_BTN_PRIMARY}>
              {stripeLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>{stripeLoading ? 'Creating' : 'Create Stripe Session'}</span>
            </button>
          </>
        }
      >
        <div className="space-y-4 text-xs">
          <form id="test-stripe-form" onSubmit={handleGenerateStripeSession} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1">Amount</label>
                <input
                  type="number"
                  value={stripeAmount}
                  onChange={e => setStripeAmount(e.target.value)}
                  className={RE_INPUT}
                  required
                />
              </div>
              <div>
                <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1">Currency</label>
                <SalonSelect
                  aria-label="Currency"
                  hoverHighlightTone="mint"
                  value={stripeCurrency}
                  onValueChange={setStripeCurrency}
                  className={RE_INPUT}
                >
                  <option value="usd">USD ($)</option>
                  <option value="inr">INR (₹)</option>
                  <option value="eur">EUR (€)</option>
                  <option value="gbp">GBP (£)</option>
                  <option value="aed">AED (د.إ)</option>
                </SalonSelect>
              </div>
            </div>
            <div>
              <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1">Package / Service Title</label>
              <input
                type="text"
                value={stripeTitle}
                onChange={e => setStripeTitle(e.target.value)}
                className={RE_INPUT}
                required
              />
            </div>
          </form>

          {stripeResult && (
            <div className="p-3 bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.10] rounded-xl space-y-2">
              {stripeResult.error ? (
                <div className="text-amber-800 dark:text-amber-300 font-semibold">{stripeResult.error}</div>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900 dark:text-zinc-100">Checkout Session Created:</span>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(stripeResult.url, 'stripe_link')}
                      className="text-[#0f766e] dark:text-teal-400 font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      {copiedText === 'stripe_link' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedText === 'stripe_link' ? 'Copied' : 'Copy URL'}</span>
                    </button>
                  </div>
                  <div className="p-2 bg-white/90 dark:bg-[#14161c] rounded-lg border border-slate-200/80 dark:border-white/[0.10] font-mono text-[11px] truncate text-slate-900 dark:text-zinc-100">
                    {stripeResult.url}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </ReModal>

      {/* ── TEST MODAL 3: META CAPI TEST EVENT ── */}
      <ReModal
        open={activeTestModal === 'capi'}
        onClose={() => setActiveTestModal(null)}
        title="Dispatch Meta CAPI Closed-Loop Event"
        subtitle="Send a SHA-256 hashed server conversion event to Meta Events Manager"
        maxWidthClass="max-w-lg"
        footer={
          <>
            <button type="button" onClick={() => setActiveTestModal(null)} className={RE_BTN_SECONDARY}>
              Cancel
            </button>
            <button type="submit" form="test-capi-form" disabled={capiLoading} className={RE_BTN_PRIMARY}>
              {capiLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span>{capiLoading ? 'Sending CAPI Event' : 'Send Event to Meta'}</span>
            </button>
          </>
        }
      >
        <div className="space-y-4 text-xs">
          <form id="test-capi-form" onSubmit={handleDispatchCAPI} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1">Conversion Event Name</label>
                <SalonSelect
                  aria-label="Conversion Event Name"
                  hoverHighlightTone="mint"
                  value={capiEvent}
                  onValueChange={setCapiEvent}
                  className={RE_INPUT}
                >
                  <option value="Lead">Lead (Form Acknowledged)</option>
                  <option value="QualifiedLead">QualifiedLead (CRM Qualified)</option>
                  <option value="Purchase">Purchase (Payment Captured)</option>
                  <option value="Schedule">Schedule (Appointment Booked)</option>
                </SalonSelect>
              </div>
              <div>
                <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1">Conversion Value (₹)</label>
                <input
                  type="number"
                  value={capiValue}
                  onChange={e => setCapiValue(e.target.value)}
                  className={RE_INPUT}
                />
              </div>
            </div>

            <div>
              <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1">Customer Phone (SHA-256 Hashed)</label>
              <input
                type="text"
                value={capiPhone}
                onChange={e => setCapiPhone(e.target.value)}
                className={RE_INPUT}
                required
              />
            </div>

            <div>
              <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1">
                Meta Leadgen ID (100% Match Rate)
              </label>
              <input
                type="text"
                value={capiLeadId}
                onChange={e => setCapiLeadId(e.target.value)}
                className={`${RE_INPUT} font-mono`}
              />
            </div>
          </form>

          {capiResult && (
            <div className="p-3 bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.10] rounded-xl space-y-1">
              {capiResult.error ? (
                <div className="text-amber-800 dark:text-amber-300 font-semibold">{capiResult.error}</div>
              ) : (
                <>
                  <div className="font-semibold text-[#0f766e] dark:text-teal-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Meta Conversions API Event Received</span>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-zinc-400">
                    Event: <span className="font-semibold text-slate-900 dark:text-zinc-100">{capiEvent}</span> · Match Source: <span className="font-semibold text-slate-900 dark:text-zinc-100">System Generated (lead_id)</span>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </ReModal>

      {/* ── TEST MODAL 4: TELEPHONY TEST SIMULATOR ── */}
      <ReModal
        open={activeTestModal === 'telephony'}
        onClose={() => setActiveTestModal(null)}
        title="Simulate Cloud Calling"
        subtitle="Trigger an outbound test call from your active calling line"
        maxWidthClass="max-w-lg"
        footer={
          <>
            <button type="button" onClick={() => setActiveTestModal(null)} className={RE_BTN_SECONDARY}>
              Cancel
            </button>
            <button type="submit" form="test-telephony-form" disabled={telephonyLoading} className={RE_BTN_PRIMARY}>
              {telephonyLoading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Phone className="w-3.5 h-3.5" />}
              <span>{telephonyLoading ? 'Dispatching Call' : 'Execute Call Action'}</span>
            </button>
          </>
        }
      >
        <div className="space-y-4 text-xs">
          <form id="test-telephony-form" onSubmit={handleTriggerTelephony} className="space-y-3">
            {telephonyStatus?.whatsappVoipEnabled === true ? (
              <div>
                <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1.5">Calling Strategy</label>
                <SalonSegmentedControl
                  layoutId="connector-telephony-test-type"
                  compact={false}
                  equalWidth
                  ariaLabel="Select calling test strategy"
                  value={callType}
                  onChange={(val) => setCallType(val as 'whatsapp_button' | 'outbound_twilio')}
                  options={[
                    { value: 'outbound_twilio', label: 'Cloud Voice (+91 · 12 Cr/m)' },
                    { value: 'whatsapp_button', label: 'WhatsApp Call Invite' }
                  ]}
                />
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.10] flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-800 dark:text-zinc-200">Cloud Direct Voice (+91)</span>
                <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">12 Calling Cr/min Outbound</span>
              </div>
            )}

            <div>
              <label className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1">Target Phone Number</label>
              <input
                type="text"
                value={telephonyPhone}
                onChange={e => setTelephonyPhone(e.target.value)}
                className={`${RE_INPUT} tabular-nums`}
                required
              />
            </div>
          </form>

          {telephonyResult && (
            <div className={`p-3 rounded-xl space-y-1 border ${
              telephonyResult.error
                ? 'bg-amber-50/80 dark:bg-amber-950/25 border-amber-300/70 dark:border-amber-500/35 text-amber-800 dark:text-amber-300'
                : 'bg-white/85 dark:bg-white/[0.06] border-emerald-300/70 dark:border-teal-500/35 text-slate-800 dark:text-zinc-100'
            }`}>
              {telephonyResult.error ? (
                <div className="space-y-1.5">
                  <div className="font-semibold flex items-start gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{telephonyResult.error}</span>
                  </div>
                  {callType === 'whatsapp_button' && (
                    telephonyResult.error.toLowerCase().includes('not registered on whatsapp') ||
                    telephonyResult.error.toLowerCase().includes('not on whatsapp')
                  ) && (
                    <div className="pt-1.5 border-t border-amber-300/60 dark:border-amber-500/30 flex items-center justify-between gap-2">
                      <span className="text-[11px]">Switch to Cloud Voice (+91 PSTN):</span>
                      <button
                        type="button"
                        onClick={() => {
                          setCallType('outbound_twilio');
                          setTelephonyResult(null);
                        }}
                        className="h-7 px-2.5 rounded-lg bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white font-semibold text-[11px] cursor-pointer"
                      >
                        Switch to Cloud Voice
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <div className="font-semibold text-[#0f766e] dark:text-teal-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Calling Action Executed</span>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-zinc-400">
                    Method:{' '}
                    <span className="font-semibold text-slate-900 dark:text-zinc-100">
                      {callType === 'whatsapp_button'
                        ? 'WhatsApp Interactive Call Button'
                        : 'Cloud Outbound Trunk (+91)'}
                    </span>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </ReModal>
    </div>
  );
};
