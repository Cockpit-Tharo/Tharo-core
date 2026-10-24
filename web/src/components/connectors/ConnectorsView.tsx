'use client';

import React, { useState } from 'react';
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
  DollarSign,
  Phone,
  BarChart3,
  X,
  Globe
} from 'lucide-react';

interface ConnectorsViewProps {
  tenant: Tenant | null;
}

type CategoryFilter = 'all' | 'payments' | 'marketing' | 'voice';

export const ConnectorsView: React.FC<ConnectorsViewProps> = ({ tenant }) => {
  const [activeCategory, setActiveCategory] = useState<CategoryFilter>('all');
  const [activeModal, setActiveModal] = useState<'razorpay' | 'stripe' | 'capi' | 'telephony' | null>(null);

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

  const [copiedLink, setCopiedLink] = useState(false);

  // Handlers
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

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const connectors = [
    {
      id: 'meta-ads',
      name: 'Meta Ads & CAPI Closed-Loop',
      category: 'marketing',
      badge: 'Active & Verified',
      badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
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
      onAction: () => setActiveModal('capi')
    },
    {
      id: 'razorpay',
      name: 'Razorpay Payment Gateway',
      category: 'payments',
      badge: 'Active & Connected',
      badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      icon: <CreditCard className="w-6 h-6 text-indigo-600" />,
      iconBg: 'bg-indigo-50 border-indigo-100',
      description:
        'Generate dynamic payment links directly in WhatsApp conversations. Supports Google Pay, PhonePe, Paytm, UPI, Netbanking, and domestic Credit/Debit cards with cryptographic webhook verification.',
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
      actionLabel: 'Generate Payment Link',
      onAction: () => setActiveModal('razorpay')
    },
    {
      id: 'telephony',
      name: 'Telephony & Smart Calling',
      category: 'voice',
      badge: 'Active & Hybrid',
      badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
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
      onAction: () => setActiveModal('telephony')
    },
    {
      id: 'stripe',
      name: 'Stripe International Gateway',
      category: 'payments',
      badge: 'Active & Ready',
      badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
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
      actionLabel: 'Create Global Checkout',
      onAction: () => setActiveModal('stripe')
    },
    {
      id: 'upicall',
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
        { label: 'QR Image', value: 'Instant' }
      ],
      actionLabel: 'View UPI Specs',
      onAction: () => setActiveModal('razorpay')
    }
  ];

  const filteredConnectors = activeCategory === 'all'
    ? connectors
    : connectors.filter(c => c.category === activeCategory);

  return (
    <div className="flex-1 flex flex-col h-full bg-[#f0f2f5] overflow-y-auto font-sans">
      {/* Top Banner Header */}
      <div className="bg-white border-b border-[#e9edef] px-6 py-6 shrink-0 shadow-2xs">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#008069]/10 text-[#008069] flex items-center justify-center">
                <Plug className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-[#111b21] tracking-tight">
                  Connectors & Integrations Hub
                </h1>
                <p className="text-xs text-[#54656f]">
                  Modular capability pipes plugged into your WhatsApp business kernel. Manage payment gateways, ad automation, and telephony.
                </p>
              </div>
            </div>
          </div>

          {/* Status Pills */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>5 Connectors Active</span>
            </div>
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-800 text-xs font-semibold">
              <Zap className="w-3.5 h-3.5" />
              <span>Meta CAPI 100% Match</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="max-w-6xl mx-auto w-full p-6 space-y-6 flex-1">
        {/* Category Filters Bar */}
        <div className="flex items-center justify-between border-b border-[#d1d7db] pb-3">
          <div className="flex items-center gap-1.5">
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

              {/* Action Button */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={connector.onAction}
                  className="w-full py-2 px-3 rounded-lg bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition shadow-xs"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{connector.actionLabel}</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── MODAL 1: RAZORPAY TEST LINK GENERATOR ── */}
      {activeModal === 'razorpay' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 border border-[#e9edef] space-y-4">
            <div className="flex items-center justify-between border-b border-[#e9edef] pb-3">
              <div className="flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-indigo-600" />
                <h3 className="font-bold text-sm text-[#111b21]">Generate Razorpay Payment Link</h3>
              </div>
              <button onClick={() => setActiveModal(null)} className="p-1 rounded-full text-[#54656f] hover:bg-[#e9edef]">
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
                  onClick={() => setActiveModal(null)}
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
                        onClick={() => copyToClipboard(rzpResult.shortUrl)}
                        className="text-indigo-600 hover:text-indigo-800 font-semibold flex items-center gap-1"
                      >
                        {copiedLink ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedLink ? 'Copied!' : 'Copy Link'}</span>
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

      {/* ── MODAL 2: STRIPE TEST CHECKOUT ── */}
      {activeModal === 'stripe' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 border border-[#e9edef] space-y-4">
            <div className="flex items-center justify-between border-b border-[#e9edef] pb-3">
              <div className="flex items-center gap-2">
                <Globe className="w-5 h-5 text-purple-600" />
                <h3 className="font-bold text-sm text-[#111b21]">Generate Stripe Global Checkout</h3>
              </div>
              <button onClick={() => setActiveModal(null)} className="p-1 rounded-full text-[#54656f] hover:bg-[#e9edef]">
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
                  onClick={() => setActiveModal(null)}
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
                        onClick={() => copyToClipboard(stripeResult.url)}
                        className="text-purple-600 hover:text-purple-800 font-semibold flex items-center gap-1"
                      >
                        {copiedLink ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedLink ? 'Copied!' : 'Copy URL'}</span>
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

      {/* ── MODAL 3: META CAPI TEST EVENT ── */}
      {activeModal === 'capi' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 border border-[#e9edef] space-y-4">
            <div className="flex items-center justify-between border-b border-[#e9edef] pb-3">
              <div className="flex items-center gap-2">
                <Target className="w-5 h-5 text-blue-600" />
                <h3 className="font-bold text-sm text-[#111b21]">Dispatch Meta CAPI Closed-Loop Event</h3>
              </div>
              <button onClick={() => setActiveModal(null)} className="p-1 rounded-full text-[#54656f] hover:bg-[#e9edef]">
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
                  onClick={() => setActiveModal(null)}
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

      {/* ── MODAL 4: TELEPHONY TEST SIMULATOR ── */}
      {activeModal === 'telephony' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 border border-[#e9edef] space-y-4">
            <div className="flex items-center justify-between border-b border-[#e9edef] pb-3">
              <div className="flex items-center gap-2">
                <PhoneCall className="w-5 h-5 text-teal-600" />
                <h3 className="font-bold text-sm text-[#111b21]">Simulate Telephony & WhatsApp Calling</h3>
              </div>
              <button onClick={() => setActiveModal(null)} className="p-1 rounded-full text-[#54656f] hover:bg-[#e9edef]">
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
                  onClick={() => setActiveModal(null)}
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
