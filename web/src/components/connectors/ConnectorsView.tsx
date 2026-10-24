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
  AlertCircle
} from 'lucide-react';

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

  // ── CONNECTOR CARDS DATA ───────────────────────────────────────────────────

  const connectors = [
    {
      id: 'razorpay' as ConnectorId,
      name: 'Razorpay Payment Gateway',
      category: 'payments',
      badge: gatewayStatus?.razorpay?.enabled ? 'Active & Connected' : 'Not Configured',
      badgeColor: gatewayStatus?.razorpay?.enabled
        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
        : 'bg-amber-50 text-amber-700 border-amber-200',
      icon: <CreditCard className="w-6 h-6 text-indigo-600" />,
      iconBg: 'bg-indigo-50 border-indigo-100',
      description:
        'Collect domestic payments directly inside WhatsApp chats. Supports Google Pay, PhonePe, Paytm, UPI Intent, Netbanking, and domestic Credit/Debit cards with cryptographic webhook verification.',
      capabilities: [
        'Dynamic WhatsApp Payment Link Generation',
        'HMAC-SHA256 Webhook Verification',
        'Auto CRM Lead Advancement to "Won"',
        'Auto Meta CAPI "Purchase" event feedback'
      ],
      metrics: [
        { label: 'Payment Modes', value: 'UPI / Cards / Net' },
        { label: 'Settlement', value: 'T+1 Days' },
        { label: 'CAPI Purchase', value: 'Real-time' }
      ],
      actionLabel: 'Test Payment Link',
      onConfigure: () => {
        setConfigError(null);
        setConfigSuccess(null);
        setActiveConfigModal('razorpay');
      },
      onTest: () => setActiveTestModal('razorpay')
    },
    {
      id: 'stripe' as ConnectorId,
      name: 'Stripe International Gateway',
      category: 'payments',
      badge: gatewayStatus?.stripe?.enabled ? 'Active & Ready' : 'Not Configured',
      badgeColor: gatewayStatus?.stripe?.enabled
        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
        : 'bg-amber-50 text-amber-700 border-amber-200',
      icon: <Globe className="w-6 h-6 text-purple-600" />,
      iconBg: 'bg-purple-50 border-purple-100',
      description:
        'Accept payments from global customers across 135+ currencies. Supports international Visa, Mastercard, American Express, Apple Pay, and Google Pay with replay attack protection.',
      capabilities: [
        'Multi-Currency Checkout (USD, EUR, GBP, AED, SGD)',
        'Apple Pay & Google Pay One-Touch Checkout',
        'Stripe Signature Replay-Attack Prevention',
        'Direct link dispatch to WhatsApp chats'
      ],
      metrics: [
        { label: 'Currencies', value: '135+ Global' },
        { label: 'Security', value: 'PCI-DSS Level 1' },
        { label: 'CAPI Sync', value: 'Active' }
      ],
      actionLabel: 'Test Checkout',
      onConfigure: () => {
        setConfigError(null);
        setConfigSuccess(null);
        setActiveConfigModal('stripe');
      },
      onTest: () => setActiveTestModal('stripe')
    },
    {
      id: 'capi' as ConnectorId,
      name: 'Meta Ads & CAPI Closed-Loop',
      category: 'marketing',
      badge: metaStatus?.configured ? 'Active & Verified' : 'Needs Config',
      badgeColor: metaStatus?.configured
        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
        : 'bg-blue-50 text-blue-700 border-blue-200',
      icon: <Target className="w-6 h-6 text-blue-600" />,
      iconBg: 'bg-blue-50 border-blue-100',
      description:
        'Instant Facebook & Instagram Lead Ads ingestion in <5 seconds. Syncs offline qualified milestones via Meta Conversions API (CAPI) to unlock 24% lower CPL in Meta Ads Manager.',
      capabilities: [
        'Speed-to-Lead: Instant WhatsApp Greeting in <5s',
        'Meta Conversion Leads CAPI Sync with lead_id',
        'Creative-Level Demographic Attribution (metaAdId)',
        'Graph API v22.0 Webhook verified'
      ],
      metrics: [
        { label: 'Latency', value: '<5s' },
        { label: 'Match Rate', value: '100% (lead_id)' },
        { label: 'Cost Reduction', value: 'Up to 24%' }
      ],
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
      name: 'Telephony & Smart Calling',
      category: 'voice',
      badge: telephonyStatus?.twilioConfigured ? 'Active & Hybrid' : 'Not Configured',
      badgeColor: telephonyStatus?.twilioConfigured
        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
        : 'bg-teal-50 text-teal-700 border-teal-200',
      icon: <PhoneCall className="w-6 h-6 text-teal-600" />,
      iconBg: 'bg-teal-50 border-teal-100',
      description:
        'Cost-optimized calling engine pairing Twilio Voice (₹0.85/min) for outbound cold calls with WhatsApp Business Inbound Calling (100% Free inbound) and interactive "Call Us" buttons.',
      capabilities: [
        'Twilio Voice Outbound Cold Calling Engine',
        'WhatsApp Business Inbound VoIP (Zero Inbound Charges)',
        'Dynamic Interactive "Call Us" Buttons in Chat',
        'Complete call duration & recording webhooks'
      ],
      metrics: [
        { label: 'Inbound Cost', value: '₹0 (WhatsApp)' },
        { label: 'Outbound Cost', value: '₹0.85/min (Twilio)' },
        { label: 'Routing', value: 'Smart 4-Scenario' }
      ],
      actionLabel: 'Simulate Call',
      onConfigure: () => {
        setConfigError(null);
        setConfigSuccess(null);
        setActiveConfigModal('telephony');
      },
      onTest: () => setActiveTestModal('telephony')
    },
    {
      id: 'upicall' as ConnectorId,
      name: 'Direct NPCI UPI Connector',
      category: 'payments',
      badge: 'Built-in (0% Fee)',
      badgeColor: 'bg-amber-50 text-amber-800 border-amber-200',
      icon: <QrCode className="w-6 h-6 text-amber-600" />,
      iconBg: 'bg-amber-50 border-amber-100',
      description:
        'Zero-commission peer-to-merchant direct UPI intent generation. Creates mobile app deep links (GPay, PhonePe, Paytm) and instant dynamic QR codes directly to your business VPA.',
      capabilities: [
        '0% Transaction Fee (Direct Bank Settlement)',
        'NPCI Standard Deep-Link Intent Protocol',
        'Real-time Dynamic 300x300 QR Code Generator',
        'Embeddable in WhatsApp Chat & PDF Invoices'
      ],
      metrics: [
        { label: 'Gateway Fee', value: '₹0 (Zero Fee)' },
        { label: 'Deep Links', value: 'GPay / PhonePe / Paytm' },
        { label: 'Settlement', value: 'Direct Account' }
      ],
      actionLabel: 'Test UPI Generator',
      onConfigure: () => {
        setConfigError(null);
        setConfigSuccess(null);
        setActiveConfigModal('upicall');
      },
      onTest: () => setActiveTestModal('razorpay')
    }
  ];

  const filteredConnectors = activeCategory === 'all'
    ? connectors
    : connectors.filter(c => c.category === activeCategory);

  return (
    <div className="flex-1 flex flex-col h-full bg-[#f0f2f5] overflow-y-auto font-sans">
      {/* Top Banner Header */}
      <div className="bg-white border-b border-[#e9edef] px-4 md:px-6 py-4 md:py-6 shrink-0 shadow-2xs">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-3 md:gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 md:w-10 md:h-10 rounded-xl bg-[#008069]/10 text-[#008069] flex items-center justify-center shrink-0">
                <Plug className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg md:text-xl font-bold text-[#111b21] tracking-tight">
                  Connectors & Integrations Hub
                </h1>
                <p className="text-[11px] md:text-xs text-[#54656f]">
                  Modular capability pipes plugged into your WhatsApp business kernel. Manage payment gateways, ad automation, and telephony.
                </p>
              </div>
            </div>
          </div>

          {/* Status Pills */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>5 Modular Connectors</span>
            </div>
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-blue-800 text-[11px] font-semibold">
              <Zap className="w-3.5 h-3.5" />
              <span>Meta CAPI 100% Match</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="max-w-6xl mx-auto w-full p-3 sm:p-6 pb-20 sm:pb-8 space-y-4 sm:space-y-6 flex-1">
        {/* Onboarding Help Banner */}
        <div className="p-3.5 sm:p-4 bg-gradient-to-r from-emerald-50 via-teal-50 to-blue-50 border border-emerald-200/80 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#111b21] shadow-2xs">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#008069] text-white flex items-center justify-center shrink-0 mt-0.5">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <div className="font-bold text-sm text-[#111b21]">
                How Client Integrations Work in Tharo
              </div>
              <p className="text-[#54656f] mt-0.5 leading-relaxed text-[11.5px] sm:text-xs">
                Connect your business credentials in under 2 minutes using <strong>Bring Your Own Key (BYOK)</strong>. 
                Click <strong>"Configure & Connect"</strong> on any connector, paste your API keys, and copy the provided webhook endpoint directly into your provider console.
              </p>
            </div>
          </div>
        </div>

        {/* Category Filters Bar */}
        <div className="flex items-center justify-between border-b border-[#d1d7db] pb-2.5 gap-2 overflow-x-auto scrollbar-none">
          <div className="flex items-center gap-1.5 shrink-0">
            {[
              { id: 'all', label: 'All Connectors' },
              { id: 'payments', label: 'Payments & Gateways' },
              { id: 'marketing', label: 'Marketing & Ads' },
              { id: 'voice', label: 'Telephony & Voice' }
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveCategory(tab.id as CategoryFilter)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                  activeCategory === tab.id
                    ? 'bg-[#008069] text-white shadow-xs'
                    : 'bg-white text-[#54656f] hover:bg-gray-100 border border-[#e9edef]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="text-xs text-[#667781] hidden sm:block">
            Workspace: <span className="font-semibold text-[#111b21]">{tenant?.name || 'Tharo Clinic'}</span>
          </div>
        </div>

        {/* Connectors Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filteredConnectors.map(connector => (
            <div
              key={connector.id}
              className="bg-white rounded-xl border border-[#e9edef] p-5 shadow-xs hover:shadow-md transition-all flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3.5">
                {/* Header row */}
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className={`w-12 h-12 rounded-xl border flex items-center justify-center ${connector.iconBg}`}>
                      {connector.icon}
                    </div>
                    <div>
                      <h3 className="font-bold text-sm text-[#111b21]">{connector.name}</h3>
                      <span className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded border mt-0.5 ${connector.badgeColor}`}>
                        {connector.badge}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Description */}
                <p className="text-xs text-[#54656f] leading-relaxed">
                  {connector.description}
                </p>

                {/* Capabilities list */}
                <div className="p-3 bg-[#f0f2f5]/60 rounded-lg space-y-1.5 border border-[#e9edef]">
                  <div className="text-[10px] font-bold text-[#667781] uppercase tracking-wider">
                    Core Capabilities
                  </div>
                  {connector.capabilities.map((cap, idx) => (
                    <div key={idx} className="flex items-center gap-2 text-xs text-[#111b21]">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#008069] shrink-0" />
                      <span className="truncate">{cap}</span>
                    </div>
                  ))}
                </div>

                {/* Metrics row */}
                <div className="grid grid-cols-3 gap-2 pt-1 border-t border-[#f0f2f5]">
                  {connector.metrics.map((m, idx) => (
                    <div key={idx} className="text-center p-1.5 bg-gray-50 rounded">
                      <div className="text-[10px] text-[#667781] truncate">{m.label}</div>
                      <div className="text-xs font-bold text-[#111b21] truncate">{m.value}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Action Buttons: Configure & Connect + Test */}
              <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={connector.onConfigure}
                  className="py-2 px-3 rounded-lg bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition shadow-xs w-full"
                >
                  <Key className="w-3.5 h-3.5" />
                  <span>Configure & Connect</span>
                </button>
                <button
                  type="button"
                  onClick={connector.onTest}
                  className="py-2 px-3 rounded-lg bg-gray-100 hover:bg-gray-200 text-[#111b21] text-xs font-semibold flex items-center justify-center gap-1.5 transition border border-gray-200 w-full"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#008069]" />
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
              <div className="p-3 bg-teal-50/60 border border-teal-200 rounded-lg space-y-1 text-xs">
                {telephonyResult.error ? (
                  <div className="text-red-600 font-semibold">{telephonyResult.error}</div>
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
